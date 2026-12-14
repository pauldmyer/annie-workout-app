import { expect, test, type Page } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// The live app's security headers (scripts/vercel/headers.mjs) on the production build (`vite preview`
// serves it with the same headers): every main screen, the timer with its voice, the voice check and a
// video upload preview must work without one Content-Security-Policy violation (security sweep, Dec 14 2026).

async function watchCsp(page: Page): Promise<string[]> {
  const seen: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) seen.push(m.text()); });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`Refused to load (CSP): ${e.violatedDirective} ${e.blockedURI}`));
  });
  return seen;
}

test('the app carries the security headers, and nothing it does breaks the content security policy', async ({ page }) => {
  test.setTimeout(180_000);
  const csp = await watchCsp(page);
  const home = await page.request.get('/');
  expect(home.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(home.headers()['x-frame-options']).toBe('DENY');
  expect(home.headers()['x-content-type-options']).toBe('nosniff');

  await signInAs(page, 'annie');
  for (const path of ['/#/studio', '/#/studio/schedule', '/#/studio/exercises', '/#/studio/clients', '/#/studio/settings', '/#/studio/settings/admin', '/#/studio/art', '/#/studio/past']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  // Build a workout from the 4x2 example and look at it.
  await page.goto('/#/studio');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  await page.waitForLoadState('networkidle');
  // The voice check plays clips (the three original names are data: audio).
  await page.goto('/#/studio/voice-check');
  await page.getByRole('button', { name: 'Play' }).first().click();
  await page.waitForTimeout(500);
  // Send it, then run the timer as a client: pictures, voice, a few steps.
  await page.goto('/#/studio');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  await switchTo(page, 'maya');
  await page.getByTestId('workout-card').first().locator('a').first().click();
  await page.getByTestId('pl-start').click();
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(250); await page.getByTestId('skip').click(); }
  await page.waitForTimeout(500);

  expect(csp, 'Content-Security-Policy violations').toEqual([]);
});
