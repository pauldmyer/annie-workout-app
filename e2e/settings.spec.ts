import { expect, test, type Page } from '@playwright/test';
import { lastEmail, signInAs } from './helpers';

// Settings: the client app's tab, and the Studio's (with Admin). iPhone WebKit and desktop.
const codeIn = (text: string) => /\b(\d{6})\b/.exec(text)![1]!;
const sentTo = async (page: Page, to: string) => ((await (await page.request.get('/api/dev/outbox')).json()) as { to: string }[]).filter((e) => e.to === to).length;

async function openSettings(page: Page, section?: string) {
  await page.getByTestId('nav-settings').click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  if (section) await open(page, section);
}
/** From the Settings list (or Admin's), one section's own page. */
async function open(page: Page, section: string) {
  await page.getByTestId(`settings-link-${section}`).click();
  await expect(page.getByTestId('settings-back').or(page.getByTestId('admin-back'))).toBeVisible();
}

test.describe('a client', () => {
  test('Settings from the tab bar: name, timer choices on this device, and the timer uses them', async ({ page }) => {
    await signInAs(page, 'maya');
    await openSettings(page);
    await expect(page.getByTestId('settings-link-admin')).toHaveCount(0); // no Admin for clients
    await open(page, 'account');
    await expect(page.getByTestId('settings-email')).toHaveText('maya@example.com');

    await page.getByTestId('settings-name').fill('Maya C.');
    await page.getByTestId('settings-name-save').click();
    await expect(page.getByText('Saved.')).toBeVisible();

    // Timer: defaults shown, then changed on this device.
    await page.getByTestId('settings-back').click();
    await open(page, 'timer');
    await expect(page.getByTestId('settings-countdown-3')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('settings-countdown-10').click();
    await page.getByTestId('settings-style-voice').click();
    await page.getByTestId('settings-halfway').uncheck();
    await page.getByTestId('settings-motion').uncheck();
    await page.getByTestId('settings-awake').uncheck();
    expect(await page.evaluate(() => [localStorage.getItem('timer-countdown'), localStorage.getItem('timer-countdown-style'), localStorage.getItem('timer-halfway'), localStorage.getItem('pictures-move'), localStorage.getItem('keep-awake')]))
      .toEqual(['10', '"voice"', 'false', 'false', 'false']);

    // Today greets the new name; the timer opens with the device's countdown, still changeable there.
    await page.getByTestId('nav-today').click();
    await expect(page.getByText('Hi, Maya')).toBeVisible();
    await page.getByTestId('start').first().click();
    await expect(page.getByTestId('countdown-settings')).toHaveText('10s · Count');
    await page.getByTestId('countdown-settings').click();
    await page.getByRole('dialog').getByTestId('countdown-5').click();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.goto('/#/settings/timer');
    await expect(page.getByTestId('settings-countdown-5')).toHaveAttribute('aria-checked', 'true');
    // Moving pictures off: the workout's pictures hold still.
    await page.getByTestId('nav-today').click();
    await page.getByTestId('workout-card').first().getByRole('link', { name: 'See the moves' }).click();
    await expect(page.locator('.detail-moves .pose-loop').first()).toBeVisible();
    await expect(page.locator('.detail-moves .pose-loop[data-moving]')).toHaveCount(0);
  });

  test('text size: the whole app except the timer, kept on this device', async ({ page }) => {
    await signInAs(page, 'maya');
    await openSettings(page, 'display');
    // Large unless this device chose otherwise (Luke, Dec 10 2026: easier to read).
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
    await page.getByTestId('settings-text-normal').click();
    const base = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await page.getByTestId('settings-text-large').click();
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBeCloseTo(base * 1.125, 1);
    await page.getByTestId('settings-text-largest').click();
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'largest');
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBeCloseTo(base * 1.25, 1);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'largest');

    // The timer keeps one size whatever the setting (Luke, Dec 10 2026): its start screen and the workout
    // are exactly as at Normal, and the rest of the app is big again once it closes.
    const rootSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await page.clock.install();
    await page.goto('/#/today');
    await page.getByTestId('start').first().click();
    await expect(page.getByTestId('pl-start')).toBeVisible();
    expect(await rootSize()).toBeCloseTo(base, 1);
    await page.getByTestId('pl-start').click();
    expect(await rootSize()).toBeCloseTo(base, 1);
    for (const id of ['back', 'toggle', 'skip', 'add-rest']) await expect(page.getByTestId(id)).toBeInViewport();
    await expect(page.getByTestId('clock')).toBeInViewport();
    await page.goto('/#/today');
    await expect(page.getByTestId('workout-card').first()).toBeVisible();
    expect(await rootSize()).toBeCloseTo(base * 1.25, 1);
  });

  test('change email: a code to the new address, then sign in with it', async ({ page }) => {
    await signInAs(page, 'maya');
    await openSettings(page, 'account');
    await page.getByTestId('settings-email-change').click();
    await page.getByTestId('settings-new-email').fill('maya.chen@example.org');
    await page.getByTestId('settings-email-next').click();
    await page.getByTestId('settings-email-code').fill(codeIn((await lastEmail(page, 'maya.chen@example.org')).text));
    await page.getByTestId('settings-email-next').click();
    await expect(page.getByTestId('settings-email')).toHaveText('maya.chen@example.org');

    await page.getByTestId('settings-sign-out').click();
    await page.getByTestId('email').fill('maya.chen@example.org');
    await page.getByTestId('send-code').click();
    await page.getByTestId('code').fill(codeIn((await lastEmail(page, 'maya.chen@example.org')).text));
    await page.getByTestId('verify').click();
    await expect(page.getByText('Hi, Maya')).toBeVisible();
  });

  test('offline: the saved workouts, the space they use, and Clear with a confirmation', async ({ page }) => {
    await signInAs(page, 'maya');
    await page.getByTestId('workout-card').first().getByRole('link', { name: 'See the moves' }).click();
    await expect(page.locator('.detail-moves li').first()).toBeVisible();
    // Opening it saved it on this device (the production build also says so: e2e/pwa.spec.ts).
    // See it listed before reloading: the page waits for a save in progress, but a reload cuts it off,
    // and nothing saves it again until the workout is reopened (Dec 21 2026: this timed out now and then).
    await page.goto('/#/settings/offline');
    await expect(page.getByTestId('offline-count')).toContainText('1 workout saved');
    await page.reload(); // still there: it's kept on the device
    await expect(page.getByTestId('offline-count')).toContainText('1 workout saved');
    await expect(page.locator('[data-testid="settings-offline"] li')).toHaveCount(1);
    await page.getByTestId('offline-clear').click();
    await page.getByTestId('offline-clear-confirm').click();
    await expect(page.getByTestId('offline-count')).toHaveText('No workouts saved on this device yet.');
    await page.getByTestId('settings-back').click();
    await open(page, 'account');
    await expect(page.getByTestId('settings-email')).toBeVisible(); // still signed in
  });

  test('App: version, check for update, report a problem, Contact Annie', async ({ page }) => {
    await signInAs(page, 'maya');
    await openSettings(page, 'app');
    await expect(page.getByTestId('app-version')).toHaveText('dev');
    await page.getByTestId('check-update').click();
    await expect(page.getByTestId('update-result')).toBeVisible();
    await expect(page.getByTestId('contact-annie')).toHaveAttribute('href', /^mailto:annie@example\.com/);
    await page.getByTestId('settings-report').click();
    await page.getByTestId('problem-note').fill('The countdown was quiet');
    await page.getByTestId('problem-save').click();
    await expect(page.getByTestId('problem-text')).toContainText('Problem report from Annie Exercises');
  });

  test('sign out of all devices', async ({ page, browser }) => {
    await signInAs(page, 'maya');
    // A second device, signed in as Maya with a code.
    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const phone = await other.newPage();
    await phone.goto('/');
    await phone.getByTestId('email').fill('maya@example.com');
    await phone.getByTestId('send-code').click();
    await phone.getByTestId('code').fill(codeIn((await lastEmail(page, 'maya@example.com')).text));
    await phone.getByTestId('verify').click();
    await expect(phone.getByText('Hi, Maya')).toBeVisible();

    await openSettings(page, 'account');
    await page.getByTestId('settings-sign-out-everywhere').click();
    await page.getByTestId('confirm-sign-out-everywhere').click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await phone.reload();
    await expect(phone.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await other.close();
  });

  test('delete my account', async ({ page }) => {
    await signInAs(page, 'maya');
    await openSettings(page, 'account');
    await page.getByTestId('settings-delete').click();
    await expect(page.getByTestId('confirm-delete')).toBeDisabled();
    await page.getByTestId('delete-sure').check();
    await page.getByTestId('confirm-delete').click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    const before = await sentTo(page, 'maya@example.com');
    await page.getByTestId('email').fill('maya@example.com');
    await page.getByTestId('send-code').click();
    await expect(page.getByTestId('code')).toBeVisible();
    expect(await sentTo(page, 'maya@example.com')).toBe(before); // no account, no code
  });
});

test.describe('a trainer', () => {
  test('Settings in the Studio nav, with Admin: add and remove a trainer (no email)', async ({ page }) => {
    await signInAs(page, 'annie');
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    // Everyone's sections, then Admin: a short list, each its own page.
    for (const id of ['account', 'timer', 'display', 'offline', 'app', 'admin']) await expect(page.getByTestId(`settings-link-${id}`)).toBeVisible();
    await open(page, 'account');
    await expect(page.getByTestId('settings-delete')).toHaveCount(0); // owners can't delete themselves here
    await page.getByTestId('settings-back').click();
    await open(page, 'admin');
    await expect(page.getByTestId('admin-list')).toBeVisible();
    await open(page, 'trainers');
    const rows = page.getByTestId('trainer-row');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Owner');
    await expect(rows.first()).toContainText('You');

    await page.getByTestId('trainer-email').fill('helper@example.org');
    await page.getByTestId('trainer-name').fill('Helper');
    await page.getByTestId('trainer-add').click();
    await expect(rows).toHaveCount(2);
    expect(await sentTo(page, 'helper@example.org')).toBe(0);
    // Rename a trainer, owners included (Luke, Dec 10 2026): only the name changes, nothing is sent.
    await rows.filter({ hasText: 'helper@example.org' }).getByTestId('trainer-rename').click();
    // Typed a letter at a time, as a person does: every letter lands in the box (Luke, Dec 10 2026: the
    // box lost the cursor after each letter, because the sheet took the focus back on every redraw).
    await expect(page.getByTestId('trainer-rename-name')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Paul', { delay: 30 });
    await expect(page.getByTestId('trainer-rename-name')).toHaveValue('Paul');
    await expect(page.getByTestId('trainer-rename-name')).toBeFocused();
    await page.getByTestId('trainer-rename-save').click();
    await expect(rows.filter({ hasText: 'helper@example.org' })).toContainText('Paul');
    expect(await sentTo(page, 'helper@example.org')).toBe(0);
    const mine = rows.filter({ hasText: 'You' });
    const myName = (await mine.locator('strong').textContent())!;
    await mine.getByTestId('trainer-rename').click();
    await page.getByTestId('trainer-rename-name').fill('Annie Myer');
    await page.getByTestId('trainer-rename-save').click();
    await expect(mine).toContainText('Annie Myer');
    await mine.getByTestId('trainer-rename').click();
    await page.getByTestId('trainer-rename-name').fill(myName);
    await page.getByTestId('trainer-rename-save').click();
    await expect(mine).toContainText(myName);
    await rows.filter({ hasText: 'helper@example.org' }).getByTestId('trainer-remove').click();
    await page.getByTestId('trainer-remove-confirm').click();
    await expect(rows).toHaveCount(1);
  });

  test('email to clients off: a banner, invites copied as links, no codes for clients; on needs a confirmation', async ({ page }) => {
    await signInAs(page, 'annie');
    await page.goto('/#/studio/settings/admin/email');
    await expect(page.getByTestId('email-off-banner')).toHaveCount(0);
    await page.getByTestId('email-to-clients').uncheck();
    await expect(page.getByTestId('email-off-banner')).toBeVisible();

    await page.getByRole('link', { name: 'Clients' }).click();
    await expect(page.getByTestId('email-off-banner')).toBeVisible();
    await page.getByPlaceholder('First and last name').fill('Lee Park');
    await page.getByPlaceholder('name@example.com').fill('lee@example.org');
    await page.getByRole('button', { name: 'Add invite' }).click();
    await expect(page.getByTestId('invite-note')).toContainText('Not emailed');
    await expect(page.getByTestId('invite-url')).toHaveValue(/#\/invite\/[A-Za-z0-9_-]+$/);
    expect(await sentTo(page, 'lee@example.org')).toBe(0);

    // Maya asks for a code: the same screen as ever, and nothing is sent.
    const before = await sentTo(page, 'maya@example.com');
    await page.request.post('/api/auth/code', { data: { email: 'maya@example.com' } });
    expect(await sentTo(page, 'maya@example.com')).toBe(before);

    // Turning it back on asks first (the banner's link opens the switch).
    await page.getByTestId('email-off-banner').getByRole('link', { name: 'Settings' }).click();
    await page.getByTestId('email-to-clients').click(); // asks first: the switch stays off until confirmed
    await page.getByRole('button', { name: 'Keep it off' }).click();
    await expect(page.getByTestId('email-to-clients')).not.toBeChecked();
    await page.getByTestId('email-to-clients').click();
    await page.getByTestId('email-on-confirm').click();
    await expect(page.getByTestId('email-to-clients')).toBeChecked();
    await expect(page.getByTestId('email-off-banner')).toHaveCount(0);
  });

  test('workout defaults: a new blank workout starts with them', async ({ page }) => {
    await signInAs(page, 'annie');
    await page.goto('/#/studio/settings/admin/defaults');
    await page.getByTestId('default-work-40').click();
    await page.getByTestId('default-rest-20').click();
    await expect(page.getByTestId('default-rest-20')).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('link', { name: 'Build' }).click();
    await page.getByTestId('template-blank').click();
    await expect(page.getByTestId('default-timing')).toHaveText('Work 40s · Rest 20s');
  });

  test('data and status: backup, the app’s status, and no test email where email isn’t set up', async ({ page }) => {
    await signInAs(page, 'annie');
    await page.goto('/#/studio/settings/admin/data');
    await expect(page.getByTestId('settings-backup')).toHaveAttribute('href', '/api/export');
    await expect(page.getByTestId('app-status')).toContainText('Test data');
    await expect(page.getByTestId('app-status')).toContainText('Not set up here');
    await expect(page.getByTestId('test-email')).toBeDisabled();
    await page.getByTestId('admin-back').click();
    await open(page, 'video');
    await expect(page.getByTestId('video-usage')).toContainText('of 1.0 GB used');
  });

  test('automatic backups: the nightly one shows up, and any of them downloads', async ({ page }) => {
    await signInAs(page, 'annie');
    await page.goto('/#/studio/settings/admin/data');
    await expect(page.getByTestId('auto-backups')).toContainText('Every night the app saves a copy of everything');
    await expect(page.getByTestId('auto-backups-last')).toHaveText('The first one is saved tonight.');
    // What Vercel calls each night.
    expect((await (await page.request.get('/api/cron/backup')).json()).made).toBe(true);
    await page.reload();
    await expect(page.getByTestId('auto-backups-last')).toContainText('Last saved:');
    await page.getByTestId('auto-backups').locator('summary').click();
    const link = page.getByTestId('auto-backup-link');
    await expect(link).toHaveCount(1);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toMatch(/^annie-workouts-\d{4}-\d{2}-\d{2}\.json$/);
    const body = JSON.parse(await (await import('node:fs/promises')).readFile((await download.path())!, 'utf8'));
    expect(body.app).toBe('annie-workout-app');
  });
});

test('Settings is a short list; each section opens its own page with a back arrow', async ({ page }) => {
  await signInAs(page, 'maya');
  await openSettings(page);
  const list = page.getByTestId('settings-nav').or(page.getByTestId('settings'));
  await expect(page.locator('.settings-link')).toHaveCount(5); // Account, Timer, Display, Offline, App
  await expect(page.getByTestId('settings-link-account')).toContainText('Maya Chen · maya@example.com');
  await expect(page.getByTestId('settings-link-timer')).toContainText('3 sec · Beeps · Sound on');
  await expect(page.getByTestId('settings-countdown-3')).toHaveCount(0); // the controls live on the section pages
  await open(page, 'timer');
  await expect(page).toHaveURL(/#\/settings\/timer$/);
  await expect(page.getByTestId('settings-timer')).toBeVisible();
  await expect(page.getByTestId('settings-account')).toHaveCount(0);
  await page.getByTestId('settings-back').click();
  await expect(list.first()).toBeVisible();
  await expect(page).toHaveURL(/#\/settings$/);
});

// Start fresh (Luke, Dec 11 2026; one-time, before the reveal): backup first, then type START FRESH.
// Her past cards stay; every test workout, draft and saved template goes.
test('Start fresh: a backup first, then typed; the schedule is empty and her past cards stay', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/settings/admin/data');
  const go = page.getByTestId('start-fresh-go');
  await expect(go).toBeDisabled();
  await expect(page.getByTestId('start-fresh-type')).toBeDisabled();
  const download = page.waitForEvent('download');
  await page.getByTestId('start-fresh-backup').click();
  expect((await download).suggestedFilename()).toMatch(/^annie-workouts-.*\.json$/);
  await page.getByTestId('start-fresh-type').fill('start');
  await expect(go).toBeDisabled();
  await page.getByTestId('start-fresh-type').fill('START FRESH');
  await go.click();
  await expect(page.getByTestId('start-fresh').getByRole('status')).toContainText('Done:');
  await expect(page.getByTestId('start-fresh-type')).toBeDisabled(); // the page reloaded
  const pubs = (await (await page.request.get('/api/publications')).json()) as { id: string }[];
  expect(pubs.length).toBeGreaterThan(0);
  expect(pubs.every((p) => p.id.startsWith('pub_card-'))).toBe(true);
  expect(await (await page.request.get('/api/workouts')).json()).toEqual([]);
  await page.goto('/#/studio/schedule');
  await page.reload();
  await page.getByTestId('view-week').click();
  await expect(page.getByTestId('sched-card')).toHaveCount(0); // this week is empty
});
