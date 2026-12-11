import { expect, test } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// R7 (Dec 9 2026): Annie runs a 6 am and a 7 am class. On Clients she names them, picks who's in each, and sends
// a workout to one class or both. Clients see only their own classes' workouts.
test('two classes: set them up, send a workout to just one, and only its people see it', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.goto('/#/studio/clients'); // Classes are set up on the Clients page
  await page.getByTestId('jump-classes').click();
  await expect(page.getByTestId('settings-classes')).toBeInViewport();
  // This test is about "Only their own class" (Everyone sees every class is the default since Dec 10 2026).
  await page.getByTestId('class-workouts-their-classes').click();
  await expect(page.getByTestId('class-workouts-their-classes')).toHaveAttribute('aria-checked', 'true');

  // Not set up yet: one class with everyone in it.
  await expect(page.getByTestId('classes-not-set')).toBeVisible();
  const cards = page.getByTestId('class-card');
  await expect(cards).toHaveCount(1);
  await expect(cards.first().getByLabel('Jordan Ellis')).toBeChecked();

  // 6 am: everyone but Jordan. 7 am: just Jordan.
  await cards.first().getByTestId('class-name').fill('6 am class');
  await cards.first().getByTestId('class-time-each').fill('06:00');
  await cards.first().getByLabel('Jordan Ellis').uncheck();
  await page.getByTestId('class-add').click();
  await expect(page.getByTestId('classes-save')).toBeDisabled(); // the new class has no name yet
  await cards.nth(1).getByTestId('class-name').fill('7 am class');
  await cards.nth(1).getByTestId('class-time-each').fill('07:00');
  await cards.nth(1).getByLabel('Jordan Ellis').check();
  // Each Time box stays inside its card (an iPhone drew it past the border; Luke, Dec 10 2026).
  for (const card of await cards.all()) {
    const outer = (await card.boundingBox())!;
    const time = (await card.getByTestId('class-time-each').boundingBox())!;
    expect(time.x + time.width).toBeLessThanOrEqual(outer.x + outer.width);
  }
  await page.getByTestId('classes-save').click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await expect(page.getByTestId('classes-not-set')).toHaveCount(0);
  // Each client shows their classes.
  const row = (name: string) => page.getByTestId('client-row').filter({ hasText: name }).getByTestId('client-classes');
  await expect(row('Jordan Ellis')).toHaveText('7 am class');
  await expect(row('Maya Chen')).toHaveText('6 am class');

  // Send a workout to the 7 am class only, for today.
  await page.goto('/#/studio');
  await page.getByTestId('template-4x2').click();
  await page.getByTestId('example-4x2').click();
  await page.getByLabel('Workout title').fill('Seven Only');
  await page.getByTestId('preview-publish').click();
  const chips = page.getByTestId('class-chip');
  await expect(chips).toHaveText(['6 am class · 6:00 am', '7 am class · 7:00 am']);
  await expect(page.getByTestId('confirm-line')).toContainText('6 am class & 7 am class will see Seven Only');
  await chips.first().click(); // untick 6 am
  await expect(chips.first()).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('day-today').click();
  await expect(page.getByTestId('confirm-line')).toContainText('7 am class will see Seven Only');
  await expect(page.getByTestId('publish')).toContainText('Send to 7 am class');
  await page.getByTestId('publish').click();
  await expect(page.getByRole('status')).toContainText('7 am class');

  // Jordan (7 am) sees it; Maya (6 am) doesn't.
  await switchTo(page, 'jordan');
  await expect(page.getByText('Seven Only').first()).toBeVisible();
  await switchTo(page, 'maya');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
  await expect(page.getByText('Seven Only')).toHaveCount(0);
});

// Everything else classes touch (Luke, Dec 9 2026): Schedule's filters, inviting someone into a class,
// Send again keeping the class, and a client's Today naming it.
test('classes: Schedule filters by class, invites join a class, Send again keeps the class', async ({ page }) => {
  await signInAs(page, 'annie');
  const settings = await (await page.request.get('/api/settings')).json();
  expect(settings.settings).toBeTruthy();
  const r = await page.request.put('/api/settings', { data: { classWorkouts: 'their-classes', classes: [
    { id: 'k6', name: '6 am class', time: '06:00', memberIds: ['c_maya', 'c_priya'] },
    { id: 'k7', name: '7 am class', time: '07:00', memberIds: ['c_jordan'] },
  ] } });
  expect(r.ok()).toBe(true);

  // A workout for the 7 am class only, today.
  const pubs = (await (await page.request.get('/api/publications')).json()) as { id: string; date: string; snapshot: { title: string } }[];
  const src = pubs.find((p) => p.snapshot.title === 'Lower Back, Triceps & Glutes')!;
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const sent = await page.request.post(`/api/publications/${src.id}/republish`, { data: { audience: { type: 'class', classIds: ['k7'] }, date: today, idempotencyKey: 'seven-only' } });
  expect(sent.ok()).toBe(true);
  const seven = (await sent.json()) as { id: string };

  // Schedule: All classes, then one chip per class.
  await page.goto('/#/studio/schedule');
  await page.reload();
  await page.getByTestId('view-week').click();
  await expect(page.getByTestId('filter-class')).toHaveText('All classes');
  await expect(page.getByTestId('filter-one-class')).toHaveText(['6 am class', '7 am class']);
  const card = page.locator(`[data-pub="${seven.id}"]`);
  await expect(card).toContainText('7 am class');
  await page.getByTestId('filter-one-class').filter({ hasText: '6 am class' }).click();
  await expect(card).toHaveCount(0); // not the 6 am class's
  await page.getByTestId('filter-one-class').filter({ hasText: '7 am class' }).click();
  await expect(card).toHaveCount(1);
  await page.getByTestId('filter-class').click();
  await expect(card).toHaveCount(1);

  // Send again starts from the same class (7 am only), not every class.
  await page.goto(`/#/studio/past/${seven.id}`);
  await page.getByTestId('publish-again').click();
  const chips = page.getByTestId('class-chip');
  await expect(chips.filter({ hasText: '7 am class' })).toHaveAttribute('aria-pressed', 'true');
  await expect(chips.filter({ hasText: '6 am class' })).toHaveAttribute('aria-pressed', 'false');

  // Inviting someone straight into a class.
  await page.goto('/#/studio/clients');
  await page.getByPlaceholder('First and last name').fill('Lena Park');
  await page.getByPlaceholder('name@example.com').fill('lena@example.com');
  await page.getByTestId('invite-class').filter({ hasText: '7 am class' }).click();
  await page.getByRole('button', { name: 'Add invite' }).click();
  await expect(page.getByTestId('client-row').filter({ hasText: 'Lena Park' }).getByTestId('client-classes')).toHaveText('7 am class');
  const after = await (await page.request.get('/api/settings')).json();
  const k7 = after.settings.classes.find((k: { id: string }) => k.id === 'k7');
  expect(k7.memberIds).toHaveLength(2); // Jordan and Lena

  // Removing the 7 am class warns about its workout before saving.
  await page.getByTestId('jump-classes').click();
  await page.getByTestId('class-card').filter({ has: page.locator('input[value="7 am class"]') }).getByTestId('class-remove').click();
  await expect(page.getByTestId('class-orphaned')).toContainText('Lower Back, Triceps & Glutes');

  // Jordan's Today names his class.
  await switchTo(page, 'jordan');
  await expect(page.getByTestId('workout-card').filter({ hasText: 'Today’s 7 am class' })).toContainText('Lower Back, Triceps & Glutes');
});

// Everyone sees every class (the default; Luke, Dec 10 2026): no one is put in a class. The Studio asks
// only for each class's name and time; every client's Today shows both classes' workouts, labeled, in
// class order. Switching to "Only their own class" brings the people boxes back.
test('Everyone sees every class: no people to tick; Today shows both classes in class order', async ({ page }) => {
  await signInAs(page, 'annie');
  const r = await page.request.put('/api/settings', { data: { classes: [
    { id: 'k7', name: '7 am class', time: '07:00', memberIds: [] },
    { id: 'k6', name: '6 am class', time: '06:00', memberIds: [] },
  ] } });
  expect(r.ok()).toBe(true);
  const pubs = (await (await page.request.get('/api/publications')).json()) as { id: string; snapshot: { title: string } }[];
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const send = async (title: string, classIds: string[], key: string) => {
    const src = pubs.find((p) => p.snapshot.title === title)!;
    expect((await page.request.post(`/api/publications/${src.id}/republish`, { data: { audience: { type: 'class', classIds }, date: today, idempotencyKey: key } })).ok()).toBe(true);
  };
  await send('Lower Back, Triceps & Glutes', ['k7'], 'e-seven'); // sent first, but its class is later
  await send('Back, Biceps & Legs', ['k6'], 'e-six');

  // Studio: the switch is on Everyone; each class has a name and time, and no people boxes.
  await page.goto('/#/studio/clients');
  await page.reload();
  await page.getByTestId('jump-classes').click();
  await expect(page.getByTestId('class-workouts-everyone')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('class-card')).toHaveCount(2);
  await expect(page.getByTestId('class-member')).toHaveCount(0);
  await expect(page.getByTestId('client-classes')).toHaveCount(0);
  await expect(page.getByTestId('invite-class')).toHaveCount(0);
  // Removing a class: its workout stays on everyone's Today, just without a class name (not saved here).
  await page.getByTestId('class-card').filter({ has: page.locator('input[value="7 am class"]') }).getByTestId('class-remove').click();
  await expect(page.getByTestId('class-orphaned')).toContainText('Everyone still sees it, just without a class name');
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByTestId('class-card')).toHaveCount(2);

  // Jordan, in no class, sees both: the 6 am class's first, then the 7 am class's.
  await switchTo(page, 'jordan');
  const cards = page.getByTestId('workout-card');
  await expect(cards.filter({ hasText: 'Today’s 6 am class' })).toContainText('Back, Biceps & Legs');
  await expect(cards.filter({ hasText: 'Today’s 7 am class' })).toContainText('Lower Back, Triceps & Glutes');
  const six = (await cards.filter({ hasText: 'Today’s 6 am class' }).boundingBox())!;
  const seven = (await cards.filter({ hasText: 'Today’s 7 am class' }).boundingBox())!;
  expect(six.y).toBeLessThan(seven.y);

  // Back to "Only their own class": the people boxes return, and Jordan (in no class) sees neither.
  await switchTo(page, 'annie');
  await page.goto('/#/studio/clients');
  await page.getByTestId('jump-classes').click();
  await page.getByTestId('class-workouts-their-classes').click();
  await expect(page.getByTestId('class-member').first()).toBeVisible();
  await switchTo(page, 'jordan');
  await expect(page.getByTestId('workout-card').filter({ hasText: 'Today’s 6 am class' })).toHaveCount(0);
  await expect(page.getByTestId('workout-card').filter({ hasText: 'Today’s 7 am class' })).toHaveCount(0);
});
