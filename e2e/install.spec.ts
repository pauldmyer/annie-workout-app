import { devices, expect, test, type Browser } from '@playwright/test';
import { lastEmail, signInAs } from './helpers';

// "Add to Home Screen": the tip and the invite steps match the browser in use (src/pwa/install-guide.ts).
const SAFARI = devices['iPhone 13'].userAgent.replace(/Version\/[\d.]+/, 'Version/27.2');
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const codeIn = (text: string) => /\b(\d{6})\b/.exec(text)![1]!;

async function iphone(browser: Browser, userAgent: string, opts: { homeScreen?: boolean } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], userAgent, baseURL: test.info().project.use.baseURL });
  if (opts.homeScreen) await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  return ctx;
}

test.describe('on an iPhone', () => {
  test.skip(() => test.info().project.name !== 'iphone', 'iPhone user agents');

  test('Today: Safari 27 says the three lines → Share → View More → Add to Home Screen', async ({ browser }) => {
    const ctx = await iphone(browser, SAFARI);
    const page = await ctx.newPage();
    await signInAs(page, 'maya');
    await expect(page.getByTestId('install-hint')).toHaveAttribute('data-browser', 'ios-safari');
    await expect(page.getByTestId('install-hint')).toContainText('in Safari, tap the three lines at the left of the web address → Share → View More → Add to Home Screen');
    await ctx.close();
  });

  test('Today: Chrome says the Share icon in the address bar', async ({ browser }) => {
    const ctx = await iphone(browser, CHROME_IOS);
    const page = await ctx.newPage();
    await signInAs(page, 'maya');
    await expect(page.getByTestId('install-hint')).toHaveAttribute('data-browser', 'ios-chrome');
    await expect(page.getByTestId('install-hint')).toContainText('in Chrome, tap the Share icon in the address bar → Add to Home Screen');
    await expect(page.getByTestId('install-hint')).not.toContainText('Safari');
    await ctx.close();
  });

  test('already on the Home Screen: no tip', async ({ browser }) => {
    const ctx = await iphone(browser, SAFARI, { homeScreen: true });
    const page = await ctx.newPage();
    await signInAs(page, 'maya');
    await expect(page.getByText('Sign out')).toBeVisible();
    await expect(page.getByTestId('install-hint')).toHaveCount(0);
    await ctx.close();
  });

  test('invite opened in Chrome: Chrome’s steps, then one code inside the Home Screen app', async ({ browser }) => {
    const ctx = await iphone(browser, CHROME_IOS);
    const page = await ctx.newPage();
    await signInAs(page, 'annie');
    await page.goto('/#/studio/clients');
    await page.getByPlaceholder('First and last name').fill('Kit Moreno');
    await page.getByPlaceholder('name@example.com').fill('kit@example.org');
    await page.getByRole('button', { name: 'Add invite' }).click();
    await expect(page.locator('.client-row').filter({ hasText: 'Kit Moreno' })).toContainText('Invited');
    const link = /#\/invite\/[A-Za-z0-9_-]+/.exec((await lastEmail(page, 'kit@example.org')).text)![0];
    await page.request.post('/api/auth/logout', { data: {} });

    await page.goto('/' + link);
    const steps = page.getByTestId('install-steps');
    await expect(steps).toHaveAttribute('data-browser', 'ios-chrome');
    await expect(steps).toContainText('Share icon at the right of Chrome’s address bar');
    await expect(steps).toContainText('Open the new Annie Exercises icon');
    await expect(page.getByTestId('email')).toHaveCount(0); // no code asked for in Chrome

    // The Home Screen app Chrome made (its own storage): one code, and Kit is in.
    const app = await iphone(browser, CHROME_IOS, { homeScreen: true });
    const home = await app.newPage();
    await home.goto('/');
    await home.getByTestId('email').fill('kit@example.org');
    await home.getByTestId('send-code').click();
    await home.getByTestId('code').fill(codeIn((await lastEmail(page, 'kit@example.org')).text));
    await home.getByTestId('verify').click();
    await expect(home.getByText('Hi, Kit')).toBeVisible();
    await expect(home.getByTestId('install-hint')).toHaveCount(0);
    await app.close();
    await ctx.close();
  });
});

test('desktop Chrome: the install icon in the address bar', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'desktop Chrome');
  await signInAs(page, 'maya');
  await expect(page.getByTestId('install-hint')).toHaveAttribute('data-browser', 'desktop-chromium');
  await expect(page.getByTestId('install-hint')).toContainText('install icon at the right of the address bar');
});
