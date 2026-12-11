import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { LEAD_IN_MS, signInAs } from './helpers';

// Readable text (Dec 2026): every main screen passes axe's color-contrast check (WCAG AA: 4.5:1 for
// normal text, 3:1 for large), in the light theme and the dark one (the phone's setting, emulated).

async function contrast(page: Page, where: string) {
  await page.waitForTimeout(250); // the picture clock settles
  // Every short fade or slide-in (under a second) has finished; loops like the heart and the timer's long
  // progress don't count. A fixed wait wasn't enough on GitHub's busy machines: a menu measured mid-fade
  // read as low contrast (Dec 11 2026).
  await page.waitForFunction(() => document.getAnimations().every((a) => {
    const t = a.effect?.getComputedTiming();
    return a.playState !== 'running' || !t || t.iterations === Infinity || Number(t.duration) > 1000;
  }), undefined, { timeout: 3000 }).catch(() => {});
  const r = await new AxeBuilder({ page }).withRules(['color-contrast']).exclude('.proto-bar').analyze();
  const bad = r.violations.flatMap((v) => v.nodes.map((n) => `${where}: ${n.target.join(' ')} — ${n.any[0]?.message ?? n.failureSummary}`));
  if (process.env.A11Y_REPORT) { for (const b of bad) console.log('A11Y', b); return; } // explore: list them all
  expect(bad, bad.join('\n')).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.beforeEach(async ({ page }) => { await page.addInitScript((t) => localStorage.setItem('theme', JSON.stringify(t)), scheme); await page.emulateMedia({ colorScheme: scheme }); });

    test('sign-in', async ({ page }) => {
      await page.request.post('/api/dev/seed', { data: {} });
      await page.request.post('/api/auth/logout');
      await page.goto('/#/');
      await expect(page.getByTestId('email')).toBeVisible();
      await contrast(page, 'sign-in');
    });

    test('Studio screens', async ({ page }) => {
      await signInAs(page, 'annie');
      await contrast(page, 'Build');
      await page.getByTestId('template-4x2').click();
      await contrast(page, 'Build: example or empty');
      await page.getByTestId('example-4x2').click();
      await expect(page.getByLabel('Workout title')).toBeVisible();
      await page.getByTestId('expand-all').click();
      await contrast(page, 'builder');
      await page.getByTestId('section-0').getByTestId('move-row').first().click();
      await contrast(page, 'move sheet');
      await page.keyboard.press('Escape');
      await page.getByTestId('preview-publish').click();
      await page.getByTestId('day-tomorrow').click();
      await contrast(page, 'Preview & send');
      for (const [path, name] of [['schedule', 'Schedule'], ['past', 'Past workouts'], ['exercises', 'Exercises'], ['art', 'Pictures'], ['clients', 'Clients'], ['settings', 'Settings'], ['settings/timer', 'Settings → Timer'], ['settings/admin', 'Settings → Admin'], ['settings/admin/trainers', 'Admin → Trainers'], ['welcome', 'Welcome']] as const) {
        await page.goto(`/#/studio/${path}`);
        await page.waitForLoadState('networkidle');
        await contrast(page, name);
      }
      await page.goto('/#/studio/schedule');
      await page.getByTestId('view-month').click();
      await contrast(page, 'Schedule (month)');
      await page.getByTestId('view-week').click();
      await page.getByTestId('sched-card').first().click();
      await contrast(page, 'Schedule actions');
    });

    test('builder second pass: favorites and recent, the set menu, Save as template, your templates', async ({ page }) => {
      await signInAs(page, 'annie');
      await page.getByTestId('template-4x2').click();
      await page.getByTestId('example-4x2').click();
      await page.getByTestId('add-0').click();
      await page.getByTestId('pick-row').first().locator('..').getByTestId('fav-star').click(); // one starred, one not
      await expect(page.getByTestId('pick-favorites')).toBeVisible();
      await contrast(page, 'picker: Favorites and Recent');
      await page.keyboard.press('Escape');
      await page.getByTestId('set-menu-0').click();
      await contrast(page, 'set menu');
      await page.keyboard.press('Escape');
      await page.getByTestId('save-as-template').click();
      await contrast(page, 'Save as template');
      await page.getByTestId('template-save').click();
      await contrast(page, 'Save as template: saved');
      await page.keyboard.press('Escape');
      await page.goto('/#/studio');
      await expect(page.getByTestId('my-template')).toBeVisible();
      await contrast(page, 'Build: your templates');
      await page.getByTestId('my-template-menu').click();
      await contrast(page, 'your template menu');
      await page.goto('/#/studio/exercises');
      await contrast(page, 'Exercises with stars');
    });

    test('client screens and the timer', async ({ page }) => {
      await page.clock.install();
      await signInAs(page, 'maya');
      await contrast(page, 'Today');
      await page.getByTestId('workout-card').first().getByRole('link', { name: 'See the moves' }).click();
      await expect(page.locator('.detail-moves li').first()).toBeVisible();
      await contrast(page, 'See the moves');
      await page.goto('/#/settings');
      await contrast(page, 'client Settings');
      await page.goto('/#/today');
      await page.getByTestId('start').first().click();
      await expect(page.getByTestId('pl-start')).toBeVisible();
      await contrast(page, 'timer: ready');
      await page.getByTestId('pl-start').click();
      await page.clock.runFor(LEAD_IN_MS + 2_000);
      await expect(page.getByTestId('phase')).toHaveText('Work');
      await contrast(page, 'timer: work');
      await page.clock.runFor(45_000);
      await expect(page.getByTestId('phase')).toHaveText('Rest');
      await contrast(page, 'timer: rest');
    });
  });
}
