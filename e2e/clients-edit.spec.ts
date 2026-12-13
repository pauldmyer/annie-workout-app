import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// Luke, Dec 13 2026: trainers edit or remove clients and put them in a class, from the Clients page.
test('tap a client: edit their name and email, tag a class, and remove them after "Are you sure"', async ({ page }) => {
  page.on('dialog', () => { throw new Error('a browser pop-up appeared'); });
  await signInAs(page, 'annie');
  const put = await page.request.put('/api/settings', { data: { classes: [
    { id: 'k615', name: '6:15 Crew', time: '06:15', memberIds: [] },
    { id: 'k730', name: '7:30 Crew', time: '07:30', memberIds: [] },
  ] } });
  expect(put.ok()).toBe(true);
  await page.goto('/#/studio/clients');
  await page.reload(); // the classes were set through the API, behind the open app
  const row = (name: string) => page.getByTestId('client-row').filter({ has: page.getByTestId('client-name').getByText(name, { exact: true }) });

  // Edit: name and email (nothing is sent; the note says what happens).
  await row('Tom Becker').getByTestId('client-open').click();
  const sheet = page.getByRole('dialog'); // its title follows the name
  await sheet.getByTestId('client-edit-name').fill('Tommy Becker');
  await sheet.getByTestId('client-edit-email').fill('tommy@example.com');
  await expect(sheet.getByTestId('client-email-note')).toContainText('sign in with the new address next time');
  await sheet.getByTestId('client-save').click();
  await expect(sheet.getByTestId('client-save')).toContainText('Saved');

  // A class, one tap: it shows on their row.
  await sheet.getByTestId('client-class').filter({ hasText: '6:15 Crew' }).click();
  await expect(sheet.getByTestId('client-class').filter({ hasText: '6:15 Crew' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(row('Tommy Becker')).toContainText('tommy@example.com');
  await expect(row('Tommy Becker').getByTestId('client-classes')).toHaveText('6:15 Crew');

  // Remove: "Are you sure…?" first. Cancel keeps them; Yes, remove takes them off the list and out of the class.
  await row('Tommy Becker').getByTestId('client-open').click();
  await page.getByTestId('client-remove').click();
  const ask = page.getByRole('dialog', { name: 'Are you sure you want to remove Tommy Becker?' });
  await expect(ask).toBeVisible();
  await ask.getByTestId('client-remove-confirm-no').click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Tommy Becker' })).toBeVisible();
  await page.getByTestId('client-remove').click();
  await page.getByTestId('client-remove-confirm-yes').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row('Tommy Becker')).toHaveCount(0);
  const settings = await (await page.request.get('/api/settings')).json() as { settings: { classes: { name: string; memberIds: string[] }[] } };
  expect(settings.settings.classes.find((k) => k.name === '6:15 Crew')!.memberIds).toEqual([]);
});

test('a trainer can be put in a class from the same sheet, but not edited or removed there', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.request.put('/api/settings', { data: { classes: [{ id: 'k615', name: '6:15 Crew', time: '06:15', memberIds: [] }] } });
  await page.goto('/#/studio/clients');
  await page.reload(); // the classes were set through the API, behind the open app
  const trainer = page.getByTestId('client-row').filter({ has: page.getByTestId('client-status').getByText('Trainer') }).first();
  await trainer.getByTestId('client-open').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByTestId('client-is-trainer')).toBeVisible();
  await expect(sheet.getByTestId('client-edit-name')).toHaveCount(0);
  await expect(sheet.getByTestId('client-remove')).toHaveCount(0);
  await sheet.getByTestId('client-class').click();
  await expect(sheet.getByTestId('client-class')).toHaveAttribute('aria-pressed', 'true');
});
