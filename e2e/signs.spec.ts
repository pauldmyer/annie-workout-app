import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

// Station signs print from a laptop and from a phone (Luke, Dec 31 2026: the Print button did nothing in the
// iPhone's Home Screen app, where a web page can't print itself).

async function openSigns(page: Page) {
  await signInAs(page, 'annie');
  await page.getByTestId('template-friday').click();
  await page.getByRole('dialog').getByTestId('example-friday').click();
  await page.getByTestId('preview-publish').click();
  await page.getByTestId('day-today').click();
  await page.getByTestId('publish').click();
  await page.getByTestId('sent-print-signs').click();
  await expect(page.getByTestId('sign')).toHaveCount(13);
  await expect(page.getByTestId('print-signs')).toHaveText('Print');
}

test('iPhone: Print opens the share sheet with a PDF, one page per station', async ({ page }) => {
  await page.addInitScript(() => {
    const is = (k: string, v: unknown) => Object.defineProperty(navigator, k, { get: () => v, configurable: true });
    is('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1');
    is('platform', 'iPhone');
    is('canShare', () => true);
    is('share', async (d: ShareData) => {
      const f = d.files![0]!;
      const text = new TextDecoder('latin1').decode(await f.arrayBuffer());
      Object.assign(window, { shared: { name: f.name, type: f.type, pages: (text.match(/\/Type \/Page /g) ?? []).length, size: f.size } });
    });
    window.print = () => { Object.assign(window, { printed: true }); };
  });
  await openSigns(page);
  await expect(page.getByTestId('signs-hint')).toBeVisible();
  await page.getByTestId('print-signs').click();
  await expect.poll(() => page.evaluate(() => (window as never as { shared?: object }).shared)).toMatchObject({ name: 'Friday Circuit Dec 11 station signs.pdf', type: 'application/pdf', pages: 13 });
  expect(await page.evaluate(() => (window as never as { shared: { size: number } }).shared.size)).toBeGreaterThan(500_000); // drawn, not blank
  expect(await page.evaluate(() => 'printed' in window)).toBe(false);
});

test('Laptop and Android: Print prints the page, every sign the same size and centered', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { get: () => undefined, configurable: true });
    window.print = () => { Object.assign(window, { printed: true }); };
  });
  await openSigns(page);
  await page.getByTestId('print-signs').click();
  expect(await page.evaluate(() => 'printed' in window)).toBe(true);
  // On a Letter page: 7.5 in wide in the middle of 8.5, and short enough to leave no blank pages.
  await page.setViewportSize({ width: 816, height: 1056 });
  await page.emulateMedia({ media: 'print' });
  const boxes = await page.getByTestId('sign').evaluateAll((els) => els.map((el) => { const s = el.querySelector('svg')!.getBoundingClientRect(); return { left: Math.round(s.left), width: Math.round(s.width), height: Math.round(el.getBoundingClientRect().height) }; }));
  for (const b of boxes) { expect(b.left).toBe(48); expect(b.width).toBe(720); expect(b.height).toBeLessThan(10.5 * 96); }
});
