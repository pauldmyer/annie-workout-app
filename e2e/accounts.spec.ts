import { expect, test } from '@playwright/test';
import { lastEmail, signInAs } from './helpers';

const codeIn = (text: string) => /\b(\d{6})\b/.exec(text)![1]!;

// R5 end to end: Annie invites someone; they join from the link with an emailed code.
test('invite → confirm email with a code → Today', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/clients');
  await page.getByPlaceholder('First and last name').fill('Sam Rivera');
  await page.getByPlaceholder('name@example.com').fill('sam@example.org');
  await page.getByRole('button', { name: 'Add invite' }).click();
  await expect(page.getByRole('status')).toContainText('printed in the terminal, not sent');
  await expect(page.locator('.client-row').filter({ hasText: 'Sam Rivera' })).toContainText('Invited');

  const invite = await lastEmail(page, 'sam@example.org');
  const link = /#\/invite\/[A-Za-z0-9_-]+/.exec(invite.text)![0];
  await page.request.post('/api/auth/logout', { data: {} });

  await page.goto('/' + link);
  await expect(page.getByRole('heading', { name: 'Hi Sam' })).toBeVisible();
  await page.getByTestId('email').fill('someone-else@example.org');
  await page.getByTestId('send-code').click();
  await expect(page.getByRole('alert')).toContainText('different email');

  await page.getByTestId('email').fill('sam@example.org');
  await page.getByTestId('send-code').click();
  await page.getByTestId('code').fill(codeIn((await lastEmail(page, 'sam@example.org')).text));
  await page.getByTestId('verify').click();
  await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
  await page.getByTestId('go-today').click();
  await expect(page.getByText('Hi, Sam')).toBeVisible();
  await expect(page.getByTestId('workout-card').first()).toContainText('Upper Back, Shoulders & Legs');

  // The link is one-use.
  await page.goto('/' + link);
  await expect(page.getByRole('heading', { name: 'This invite has expired' })).toBeVisible();
});

test('sign in with an emailed code, sign out', async ({ page }) => {
  await signInAs(page, 'maya');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.getByTestId('email').fill('maya@example.com');
  await page.getByTestId('send-code').click();
  await expect(page.getByTestId('code')).toBeVisible();
  await expect(page.getByTestId('test-code')).toHaveCount(0); // only trial versions show the code
  await page.getByTestId('code').fill('000000' === codeIn((await lastEmail(page, 'maya@example.com')).text) ? '111111' : '000000');
  await page.getByTestId('verify').click();
  await expect(page.getByRole('alert')).toContainText('didn’t work');

  await page.getByTestId('code').fill(codeIn((await lastEmail(page, 'maya@example.com')).text));
  await page.getByTestId('verify').click();
  await expect(page.getByText('Hi, Maya')).toBeVisible();
  await expect(page.getByTestId('workout-card').filter({ hasText: 'Hotel gym' })).toBeVisible();
});

// A trial version (DEMO_MODE=1 on Vercel Preview) answers "Email me a code" with the code itself, and the
// sign-in screen shows it. The dev server is never a trial version (server/production.test.ts covers which
// servers answer this way), so here its answer gets the code it just emailed, as a trial version's would.
test('a trial version shows the sign-in code on screen, and it works', async ({ page }) => {
  await signInAs(page, 'maya');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.route('**/api/auth/code', async (route) => {
    const res = await route.fetch();
    const testCode = codeIn((await lastEmail(page, 'maya@example.com')).text);
    await route.fulfill({ response: res, json: { ...(await res.json()), testCode } });
  });
  await page.getByTestId('email').fill('maya@example.com');
  await page.getByTestId('send-code').click();
  const shown = page.getByTestId('test-code');
  await expect(shown).toContainText('Test version: your code is');
  const code = /\d{6}/.exec((await shown.textContent())!)![0];
  await page.getByTestId('code').fill(code);
  await page.getByTestId('verify').click();
  await expect(page.getByText('Hi, Maya')).toBeVisible();
});

// S11 (one device): drafts live on the server, not in this browser.
test('draft edits autosave to the server and survive a reload', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('example-3x3').click();
  const title = page.getByLabel('Workout title');
  await title.fill('Chest day for Monday');
  await expect(page.getByTestId('save-status')).toHaveText('saved');
  await page.reload();
  await expect(page.getByLabel('Workout title')).toHaveValue('Chest day for Monday');
  await page.goto('/#/studio');
  await expect(page.getByRole('link', { name: /Chest day for Monday/ })).toBeVisible();
});

test('Report a problem records the time, screen and workout', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('example-4x2').click();
  await expect(page.getByLabel('Workout title')).toHaveValue('Back, Biceps & Legs');
  const workoutId = /#\/studio\/w\/([^/]+)/.exec(page.url())![1]!;
  await page.getByTestId('report-problem').click();
  await page.getByTestId('problem-note').fill('Total looks too long');
  await page.getByTestId('problem-save').click();
  const text = page.getByTestId('problem-text');
  await expect(text).toContainText(`Workout ID: ${workoutId}`);
  await expect(text).toContainText(`Screen: #/studio/w/${workoutId}`);
  await expect(text).toContainText('Report ID: prob_');
  await expect(text).toContainText('What happened: Total looks too long');
});

test('Download a backup gives one JSON file with everything', async ({ page }) => {
  await signInAs(page, 'annie');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-backup').click()]);
  expect(download.suggestedFilename()).toMatch(/^annie-workouts-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(await (await import('node:fs/promises')).readFile((await download.path())!, 'utf8'));
  expect(data.exercises.length).toBeGreaterThan(50);
  expect(data.publications.length).toBe(8); // 3 demo + Annie's 5 card workouts
  expect(data.clients.length).toBe(7);
});
