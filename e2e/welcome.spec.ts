import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// A trainer's first visit to the Studio: a short welcome, once per account (the server remembers it),
// re-opened from Settings → App → Welcome tour. It never sends anything to anyone.

test('a new trainer sees the welcome once: three cards, then how to get it on the TV', async ({ page, browser }) => {
  await signInAs(page, 'annie'); // the demo trainer has already seen it
  await expect(page.getByTestId('welcome')).toHaveCount(0);
  const outbox = async () => ((await (await page.request.get('/api/dev/outbox')).json()) as unknown[]).length;
  const sent = await outbox();

  // A new trainer (added in Settings → Admin; no email is sent), signing in for the first time.
  const added = await page.request.post('/api/trainers', { data: { email: 'coach@example.org', name: 'Coach Lee' } });
  expect(added.ok()).toBe(true);
  const { id } = (await added.json()) as { id: string };
  expect((await page.request.post('/api/dev/login', { data: { userId: id } })).ok()).toBe(true);
  await page.goto('/#/studio');
  await page.reload();

  const welcome = page.getByTestId('welcome');
  await expect(welcome).toBeVisible();
  await expect(page.getByTestId('home-templates')).toHaveCount(0); // the welcome, not the Build page behind it
  await expect(welcome.locator('img.annie-mark')).toBeVisible();
  const titles = ['Build a workout', 'Send it to the class or one person', 'Run it on the TV'];
  for (const [i, title] of titles.entries()) {
    await expect(welcome.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(welcome).toContainText(`${i + 1} of 3`);
    await expect(welcome.locator('.welcome-figure svg').first()).toBeVisible(); // a figure on every card
    await expect(page.getByTestId('welcome-skip')).toBeVisible();
    await page.getByTestId('welcome-next').click();
  }
  await expect(welcome.getByRole('heading', { level: 1 })).toHaveText('How to get this on your TV');
  await expect(page.getByTestId('welcome-tv')).toContainText('AirPlay');
  await expect(page.getByTestId('welcome-tv')).toContainText('If the sound stays on the phone');
  await expect(page.getByTestId('welcome-tv')).toContainText('HDMI');
  await expect(page.getByTestId('welcome-tv')).toContainText('Run on TV');
  await page.getByTestId('welcome-done').click();
  await expect(page.getByRole('heading', { name: 'Build a workout', exact: true })).toBeVisible();

  // Once per account: not on reload, and not on another device either.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Build a workout', exact: true })).toBeVisible();
  await expect(page.getByTestId('welcome')).toHaveCount(0);
  const laptop = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const other = await laptop.newPage();
  expect((await other.request.post('/api/dev/login', { data: { userId: id } })).ok()).toBe(true);
  await other.goto('/#/studio');
  await expect(other.getByRole('heading', { name: 'Build a workout', exact: true })).toBeVisible();
  await expect(other.getByTestId('welcome')).toHaveCount(0);
  await laptop.close();

  // Re-open it from Settings → App → Welcome tour; Skip closes it.
  await page.goto('/#/studio/settings/app');
  await page.getByTestId('welcome-tour').click();
  await expect(page.getByTestId('welcome')).toBeVisible();
  await page.getByTestId('welcome-skip').click();
  await expect(page.getByRole('heading', { name: 'Build a workout', exact: true })).toBeVisible();

  expect(await outbox()).toBe(sent); // the welcome never sends anything to anyone
});

test('Skip on the first card also counts: not shown again', async ({ page }) => {
  await signInAs(page, 'annie');
  const added = await page.request.post('/api/trainers', { data: { email: 'second@example.org', name: 'Second Coach' } });
  const { id } = (await added.json()) as { id: string };
  await page.request.post('/api/dev/login', { data: { userId: id } });
  await page.goto('/#/studio/clients');
  await page.reload();
  await expect(page.getByTestId('welcome')).toBeVisible();
  await page.getByTestId('welcome-skip').click();
  await expect(page.getByRole('heading', { name: 'Clients', exact: true })).toBeVisible(); // then the page they opened
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Clients', exact: true })).toBeVisible();
  await expect(page.getByTestId('welcome')).toHaveCount(0);
});
