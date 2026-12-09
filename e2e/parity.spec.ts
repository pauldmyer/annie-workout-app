import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

// Phone and laptop stay in step (Luke, Dec 9 2026: "There should not be any lag between the two going
// forward"). This runs on both Playwright projects (iPhone and a 1440 px laptop) and walks every main
// screen in light and dark: nothing spills sideways, the brand header is there (the forest bar in
// light mode), and every Studio tab is reachable. AGENTS.md → "Phone and laptop" has the rule.

const STUDIO = ['/#/studio/schedule', '/#/studio', '/#/studio/exercises', '/#/studio/clients', '/#/studio/settings', '/#/studio/settings/admin', '/#/studio/past'];
const TABS = ['schedule', 'build', 'exercises', 'clients', 'settings'];
const FOREST = 'rgb(31, 43, 29)';

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => localStorage.setItem('theme', JSON.stringify(t)), theme);
}

/** Nothing on the page is wider than the screen (no sideways scrolling). */
async function noSidewaysScroll(page: Page, where: string) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `${where}: page scrolls sideways by ${over}px`).toBeLessThanOrEqual(1);
}

/** The visible header that carries Annie's logo: the top bar on phones, the side menu on a laptop. */
async function brandHeader(page: Page) {
  const top = page.getByTestId('studio-top');
  const side = page.locator('.studio-nav-brand');
  return (await side.isVisible()) ? side : top;
}

for (const theme of ['light', 'dark'] as const) {
  test(`Studio screens line up on this device (${theme})`, async ({ page }) => {
    await signInAs(page, 'annie');
    await setTheme(page, theme);
    for (const path of STUDIO) {
      await page.goto(path);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('h1, h2').first()).toBeVisible();
      await noSidewaysScroll(page, path);
      // Annie's logo is on screen on every Studio page, on a phone and a laptop.
      const header = await brandHeader(page);
      await expect(header.locator('.annie-logo img:visible')).toHaveCount(1);
      // Light mode: the forest bar, on both. Dark mode keeps its own look.
      if (theme === 'light') {
        await expect(header).toHaveCSS('background-color', FOREST);
        await expect(page.getByTestId('studio-top')).toBeVisible();
        await expect(page.getByTestId('studio-top')).toHaveCSS('background-color', FOREST);
      }
      // Every tab is there and reachable.
      for (const tab of TABS) await expect(page.getByTestId(`studio-tab-${tab}`)).toBeVisible();
    }
  });

  test(`client screens line up on this device (${theme})`, async ({ page }) => {
    await signInAs(page, 'maya');
    await setTheme(page, theme);
    const href = await page.getByTestId('workout-card').first().getByTestId('start').getAttribute('href');
    const id = href!.split('/').pop()!;
    for (const path of ['/#/today', `/#/workout/${id}`, '/#/settings']) {
      await page.goto(path);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await noSidewaysScroll(page, path);
      const head = page.locator('.client-head');
      await expect(head).toBeVisible();
      if (theme === 'light') await expect(head).toHaveCSS('background-color', FOREST);
    }
    // The timer's start screen: Start is on screen without scrolling.
    await page.goto(`/#/play/${id}`);
    const start = page.getByTestId('pl-start');
    await expect(start).toBeInViewport({ ratio: 1 });
    await noSidewaysScroll(page, 'timer start');
  });
}
