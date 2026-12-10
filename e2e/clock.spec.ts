import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// The tests run on Annie's clock (playwright.config.ts → TZ, Dec 10 2026): the browser and the test
// server both use Denver's date, so "today" can't differ between them, and the day only changes at
// midnight in Denver, not at 5 pm (midnight UTC) when tests used to straddle it.
test('the browser and the test server agree on today, in Denver', async ({ page }) => {
  const denver = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  await signInAs(page, 'annie');
  expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe('America/Denver');
  // The demo data puts a class workout on the server's "today".
  const pubs = (await (await page.request.get('/api/publications')).json()) as { date: string; snapshot: { title: string } }[];
  expect(pubs.map((p) => p.date)).toContain(denver);
  const browserToday = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  expect(browserToday).toBe(denver);
});
