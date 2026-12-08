import { test, type Page } from '@playwright/test';
import { LEAD_IN_MS, signInAs } from '../../e2e/helpers';

// See playwright.config.ts here. Files: <SCREENS_OUT>/<screen>.<device>.<light|dark>.png
const OUT = process.env.SCREENS_OUT ?? 'private/screens/latest';

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.beforeEach(async ({ page }) => { await page.emulateMedia({ colorScheme: scheme }); });

    const shot = async (page: Page, name: string, fullPage = false) => {
      // The dev bar is development-only: leave it out so the pictures look like the real app.
      await page.addStyleTag({ content: '.proto-bar { display: none !important; } *, *::before, *::after { caret-color: transparent !important; }' });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${name}.${test.info().project.name}.${scheme}.png`, fullPage });
    };
    const notOn = (...projects: string[]) => test.skip(projects.includes(test.info().project.name));
    const has = async (page: Page, id: string) => (await page.getByTestId(id).count()) > 0;

    test('sign-in', async ({ page }) => {
      notOn('iphone-se');
      await page.request.post('/api/dev/seed', { data: {} });
      await page.request.post('/api/auth/logout');
      await page.goto('/#/');
      await page.getByTestId('email').waitFor();
      await shot(page, '01-sign-in');
    });

    test('studio', async ({ page }) => {
      notOn('iphone-se');
      await signInAs(page, 'annie');
      await shot(page, '02-workouts-home', true);

      await page.getByTestId('example-4x2').click();
      await page.getByLabel('Workout title').waitFor();
      if (await has(page, 'collapse-all')) await page.getByTestId('collapse-all').click();
      await shot(page, '03-builder-collapsed', true);
      await shot(page, '03-builder-top');
      if (await has(page, 'expand-all')) await page.getByTestId('expand-all').click();
      await shot(page, '04-builder-expanded', true);

      await page.getByTestId('preview-publish').first().click();
      await page.getByTestId('confirm-line').waitFor();
      await shot(page, '05-preview-send', true);

      await page.goto('/#/studio/schedule');
      await page.getByTestId('cal-title').waitFor();
      await shot(page, '06-schedule');

      await page.goto('/#/studio/exercises');
      await page.getByTestId('bank-row').first().waitFor();
      await shot(page, '07-exercises');

      await page.goto('/#/studio/settings');
      await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
      await shot(page, '09-settings-list');
      await page.goto('/#/studio/settings/timer');
      await page.getByTestId('settings-countdown-3').waitFor();
      await shot(page, '10-settings-timer');

      await page.goto('/#/studio/welcome');
      await page.waitForTimeout(300);
      if (await has(page, 'welcome')) {
        for (let i = 1; await has(page, 'welcome-next'); i++) {
          await shot(page, `11-welcome-${i}`);
          await page.getByTestId('welcome-next').click();
        }
        await shot(page, '11-welcome-tv');
      }
    });

    test('clients', async ({ page }) => {
      await signInAs(page, 'annie');
      await page.goto('/#/studio/clients');
      await page.locator('.client-row').first().waitFor();
      await shot(page, '08-clients', true);
    });

    test('client and timer', async ({ page }) => {
      notOn('iphone-se');
      await page.clock.install();
      await signInAs(page, 'maya');
      await shot(page, '12-client-today', true);
      await page.getByTestId('start').first().click();
      await page.getByTestId('pl-start').waitFor();
      await shot(page, '13-timer-ready');
      await page.getByTestId('pl-start').click();
      await page.clock.runFor(LEAD_IN_MS + 4_000);
      await page.getByTestId('toggle').click(); // paused: a steady picture
      await page.getByTestId('toggle').click();
      await shot(page, '14-timer-work');
    });
  });
}
