import { devices, expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// Clients on the smallest iPhone (SE, 320 px wide): each person's name and email on their own lines
// (never squeezed or wrapped mid-name), the status beneath, and the button on the right.
const { defaultBrowserType: _browser, ...se } = devices['iPhone SE'];

test.describe('iPhone SE', () => {
  test.use(se);

  test('Clients: name, email and status each on their own line; the button aligned right', async ({ page }, info) => {
    test.skip(info.project.name !== 'iphone', 'one phone run is enough');
    await signInAs(page, 'annie');
    await page.goto('/#/studio/clients');
    const rows = page.getByTestId('client-row');
    await expect(rows).toHaveCount(8); // 7 clients, then Annie as a trainer (Luke, Dec 10 2026)
    await expect(rows.last()).toContainText('Trainer');
    await expect(rows.last().getByTestId('reinvite')).toHaveCount(0);
    const lineHeight = await rows.first().getByTestId('client-name').evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || el.getBoundingClientRect().height);
    for (const row of await rows.all()) {
      const name = (await row.getByTestId('client-name').boundingBox())!;
      const email = (await row.locator('.person-email').boundingBox())!;
      const status = (await row.getByTestId('client-status').boundingBox())!;
      expect(name.height).toBeLessThan(lineHeight * 1.5); // one line
      expect(email.y).toBeGreaterThanOrEqual(name.y + name.height - 1); // below the name
      expect(status.y).toBeGreaterThanOrEqual(email.y + email.height - 1); // below the email
      expect(name.x + name.width).toBeLessThanOrEqual(320);
      expect(await row.getByTestId('client-name').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true); // not cut off
    }
    // Dana (invited) and Chris (expired) have a button, on the right edge of the row.
    for (const who of ['Dana Kim', 'Chris Wu']) {
      const row = rows.filter({ hasText: who });
      const btn = (await row.getByTestId('reinvite').boundingBox())!;
      const box = (await row.boundingBox())!;
      expect(box.x + box.width - (btn.x + btn.width)).toBeLessThan(24);
      expect(btn.height).toBeGreaterThanOrEqual(44);
    }
    await expect(rows.filter({ hasText: 'Chris Wu' }).getByTestId('client-status')).toHaveClass(/expired/);
    await expect(rows.filter({ hasText: 'Dana Kim' }).getByTestId('client-status')).toHaveClass(/invited/);
    await expect(rows.filter({ hasText: 'Maya Chen' }).getByTestId('client-status')).toHaveClass(/joined/);
  });
});
