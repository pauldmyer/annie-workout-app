import { expect, test, type Page } from '@playwright/test';
import { encodeLink, type LinkPayload } from '../shared/claude-link';
import { lastEmail, pickRow, signInAs, switchTo } from './helpers';

// "Open in app" links from Claude (docs/family-project-plan.md §7), on the iPhone and the laptop:
// a workout link fills in a new draft (class and day ready on Preview & send) and nothing goes out
// until Send; an exercise code pasted on Build fills in the new-move form and nothing is saved until
// Save; a client is refused; a broken link says so and changes nothing.

/** The browser's day, as the app computes it (YYYY-MM-DD, local). */
const localDay = (page: Page, ahead = 0) => page.evaluate((n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, ahead);

const CLASSES = [
  { id: 'k6', name: '6 am class', time: '06:00', memberIds: ['c_maya', 'c_priya'] },
  { id: 'k7', name: '7 am class', time: '07:00', memberIds: ['c_jordan'] },
];

async function workoutLink(page: Page): Promise<string> {
  const payload: LinkPayload = {
    kind: 'workout',
    workout: {
      template: '4x2',
      title: 'Thursday legs from Claude',
      sets: [
        { moves: [{ exerciseId: 'goblet-squat' }, { name: 'Reverse Lunge' }, { name: 'Wall Ball Toss' }, { exerciseId: 'curl' }] },
        { moves: [{ exerciseId: 'sumo-squat' }, { exerciseId: 'deadlift' }, { exerciseId: 'split-squat' }, { exerciseId: 'bent-over-row' }] },
      ],
    },
    send: { date: await localDay(page, 1), classes: ['7 am class'] },
  };
  return encodeLink(payload);
}

const workoutNames = async (page: Page) => ((await (await page.request.get('/api/workouts')).json()) as { title: string }[]).map((w) => w.title);
const exerciseNames = async (page: Page) => ((await (await page.request.get('/api/exercises')).json()) as { name: string }[]).map((e) => e.name);

test('a workout link opens a new draft; a move that isn’t hers is picked by her; nothing is sent until Send', async ({ page }) => {
  await signInAs(page, 'annie');
  expect((await page.request.put('/api/settings', { data: { classes: CLASSES } })).ok()).toBe(true);
  await page.reload();
  const code = await workoutLink(page);

  await page.goto(`/#/studio/from-claude/${code}`);
  await expect(page).toHaveURL(/#\/studio\/w\/w_/);
  const draftUrl = page.url();
  await expect(page.getByRole('textbox', { name: 'Workout title' })).toHaveValue('Thursday legs from Claude');
  const note = page.getByTestId('claude-note');
  await expect(note).toContainText('From Claude: check this workout');
  await expect(note).toContainText('Nothing is sent until you tap Send');
  await expect(page.getByTestId('claude-missing')).toContainText('“Wall Ball Toss” isn’t in your exercises');
  await expect(page.getByTestId('claude-plan')).toContainText('7 am class · Tomorrow');
  // The template came with it: Annie's warm-up and the plank and stretches.
  await expect(page.getByTestId('warmup-block')).toContainText('Warm-up');
  await expect(page.getByTestId('closing-block')).toContainText('Plank');
  // Saved as a draft, not sent.
  await expect.poll(() => workoutNames(page)).toContain('Thursday legs from Claude');
  expect(((await (await page.request.get('/api/publications')).json()) as { snapshot: { title: string } }[]).some((p) => p.snapshot.title === 'Thursday legs from Claude')).toBe(false);

  // Opening the same link again goes back to the same draft (no second copy).
  await page.goto(`/#/studio/from-claude/${code}`);
  await expect(page).toHaveURL(draftUrl);
  expect((await workoutNames(page)).filter((t) => t === 'Thursday legs from Claude')).toHaveLength(1);

  // It can't be sent while a move is "not found".
  await page.getByTestId('preview-publish').click();
  await expect(page.getByTestId('publish-missing')).toContainText('“Wall Ball Toss” isn’t in your exercises');
  await expect(page.getByTestId('publish')).toBeDisabled();
  await page.getByTestId('publish-missing').getByRole('link').click();

  // Not found → pick one of hers. Never guessed.
  const set1 = page.getByTestId('section-0');
  if (await set1.getByTestId('set-toggle-0').getAttribute('aria-expanded') === 'false') await set1.getByTestId('set-toggle-0').click();
  const missing = set1.getByTestId('move-row').filter({ hasText: 'Not found: “Wall Ball Toss”' });
  await expect(missing).toContainText('Pick a move');
  await missing.click();
  await expect(page.getByTestId('missing-hint')).toBeVisible();
  await page.getByTestId('swap').click();
  const picker = page.getByRole('dialog');
  await expect(picker).toContainText('Pick a move for “Wall Ball Toss”');
  await picker.getByRole('textbox', { name: 'Search exercises' }).fill('wall sit');
  await pickRow(picker, 'Wall Sit').click();
  await expect(set1.getByTestId('move-row').nth(2)).toContainText('Wall Sit');
  await expect(page.getByTestId('claude-missing')).toHaveCount(0);

  // Preview & send starts with the class and day from the link; Send is still hers to tap.
  await page.getByTestId('preview-publish').click();
  const chips = page.getByTestId('class-chip');
  await expect(chips.filter({ hasText: '7 am class' })).toHaveAttribute('aria-pressed', 'true');
  await expect(chips.filter({ hasText: '6 am class' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('day-tomorrow')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('confirm-line')).toContainText('Everyone will see Thursday legs from Claude, for the 7 am class, on Tomorrow'); // everyone sees every class (the default)
  await expect(page.getByTestId('publish')).toHaveText(/Send to 7 am class/);
  await page.getByTestId('publish').click();
  await expect(page.getByRole('heading', { name: 'Sent' })).toBeVisible();
  const pubs = (await (await page.request.get('/api/publications')).json()) as { date: string; audience: unknown; snapshot: { title: string } }[];
  const sent = pubs.filter((p) => p.snapshot.title === 'Thursday legs from Claude');
  expect(sent).toHaveLength(1);
  expect(sent[0]!.audience).toEqual({ type: 'class', classIds: ['k7'] });
  expect(sent[0]!.date).toBe(await localDay(page, 1));
});

test('an exercise code pasted on Build fills in the new-move form; nothing is saved until Save', async ({ page }) => {
  await signInAs(page, 'annie');
  const code = await encodeLink({
    kind: 'exercise',
    exercise: {
      name: 'Bear Crawl', category: 'Core', groups: ['Core', 'Shoulders'], equipment: ['Bodyweight'],
      cue: 'Knees an inch off the floor, crawl forward and back.', easier: 'Hold the position', aliases: ['Bear Walk'],
      primaryMuscle: 'Core', spoken: 'bear crawl',
    },
  });
  // As a chat might wrap it over two lines.
  await page.getByTestId('paste-code').fill(`${code.slice(0, 40)}\n${code.slice(40)}`);
  await page.getByTestId('paste-open').click();

  const form = page.getByRole('dialog');
  await expect(form).toContainText('New move from Claude');
  await expect(form.getByTestId('claude-exercise-note')).toContainText('Nothing is saved until you tap Save');
  await expect(form.getByLabel('Name (what you call it)')).toHaveValue('Bear Crawl');
  await expect(form.getByLabel('Coaching cue (one line)')).toHaveValue('Knees an inch off the floor, crawl forward and back.');
  await expect(form.getByLabel('Other names people search for')).toHaveValue('Bear Walk');
  await expect(form.getByRole('radio', { name: 'Core' })).toHaveAttribute('aria-checked', 'true');
  await expect(form.getByTestId('claude-extras')).toContainText('Start bear crawl.');
  expect(await exerciseNames(page)).not.toContain('Bear Crawl');

  // She can change anything first.
  await form.getByLabel('Easier (optional)').fill('Hold it still, knees up');
  await form.getByTestId('new-move-save').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/studio\/exercises$/);
  await expect.poll(() => exerciseNames(page)).toContain('Bear Crawl');
  const saved = ((await (await page.request.get('/api/exercises')).json()) as { name: string; easier?: string; spoken?: string; custom?: boolean; primaryMuscle?: string }[]).find((e) => e.name === 'Bear Crawl')!;
  expect(saved).toMatchObject({ easier: 'Hold it still, knees up', spoken: 'bear crawl', custom: true, primaryMuscle: 'Core' });
  await page.getByRole('textbox', { name: 'Search exercises' }).fill('Bear Crawl');
  await expect(page.getByTestId('bank-row').filter({ hasText: 'Bear Crawl' })).toContainText('Yours');

  // The same code again points out she already has it.
  await page.goto(`/#/studio/from-claude/${code}`);
  await expect(page.getByTestId('claude-same')).toContainText('You already have “Bear Crawl”');
});

test('a client opening a link sees “not available”, and nothing is made', async ({ page }) => {
  await signInAs(page, 'maya');
  const code = await workoutLink(page);
  await page.goto(`/#/studio/from-claude/${code}`);
  await expect(page.getByRole('heading', { name: 'This page isn’t available' })).toBeVisible();
  await expect(page.getByTestId('claude-note')).toHaveCount(0);
  await switchTo(page, 'annie');
  expect(await workoutNames(page)).not.toContain('Thursday legs from Claude');
});

test('a broken or newer link says so, changes nothing, and offers the paste box', async ({ page }) => {
  await signInAs(page, 'annie');
  const code = await workoutLink(page);
  const before = (await workoutNames(page)).length;
  await page.goto(`/#/studio/from-claude/${code.slice(0, -6)}`);
  await expect(page.getByTestId('claude-link-trouble')).toContainText('incomplete or was changed');
  await expect(page.getByTestId('paste-from-claude')).toBeVisible();
  await page.goto('/#/studio/from-claude/aw7.abc.def');
  await expect(page.getByTestId('claude-link-trouble')).toContainText('newer version of the app');
  expect((await workoutNames(page)).length).toBe(before);
});

test('a link opened while signed out opens after signing in', async ({ page }) => {
  await signInAs(page, 'annie');
  const code = await workoutLink(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goto(`/#/studio/from-claude/${code}`);
  await page.getByTestId('email').fill('annie@example.com');
  await page.getByTestId('send-code').click();
  await page.getByTestId('code').fill(/\b(\d{6})\b/.exec((await lastEmail(page, 'annie@example.com')).text)![1]!);
  await page.getByTestId('verify').click();
  await expect(page.getByTestId('claude-note')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Workout title' })).toHaveValue('Thursday legs from Claude');
});

// Luke's iPhone test of both links (Dec 9 2026): a move to pick hid in a folded set, the cue was cut
// off, and a chip tapped off still looked half-chosen.

test('a move to pick in Set 2 opens Set 2; folded, it says so; the banner button opens the picker', async ({ page }) => {
  await signInAs(page, 'annie');
  const four = (ids: string[]) => ids.map((exerciseId) => ({ exerciseId }));
  const code = await encodeLink({
    kind: 'workout',
    workout: { template: '4x2', title: 'Set two missing', sets: [
      { moves: four(['goblet-squat', 'reverse-lunge', 'sumo-squat', 'curl']) },
      { moves: [{ exerciseId: 'deadlift' }, { exerciseId: 'split-squat' }, { name: 'Wall Ball Toss' }, { exerciseId: 'bent-over-row' }] },
      { moves: four(['romanian-deadlift', 'thruster', 'curtsy-lunge', 'kettlebell-swing']) },
    ] },
  });
  await page.goto(`/#/studio/from-claude/${code}`);
  await expect(page.getByTestId('claude-note')).toBeVisible();
  // Set 2 is open (not only the first set), with the "?" tile on the move to pick.
  await expect(page.getByTestId('set-toggle-1')).toHaveAttribute('aria-expanded', 'true');
  const row = page.getByTestId('section-1').getByTestId('move-row').nth(2);
  await expect(row).toContainText('Not found: “Wall Ball Toss”');
  await expect(row.getByTestId('missing-thumb')).toHaveText('?');
  await expect(page.getByTestId('set-toggle-2')).toHaveAttribute('aria-expanded', 'false');

  // Folded, the set says a move is waiting, in the warning color.
  await page.getByTestId('set-toggle-1').click();
  await expect(page.getByTestId('set-to-pick-1')).toHaveText('1 move to pick');
  await expect(page.getByTestId('section-1').getByTestId('missing-thumb')).toHaveText('?');
  expect(await page.getByTestId('set-to-pick-1').evaluate((el) => getComputedStyle(el).color)).toBe(await page.evaluate(() => {
    const p = document.createElement('p'); p.className = 'warn-text'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c;
  }));
  // Opening the draft again: the set with a move to pick opens, even though it was folded here.
  await page.reload();
  await expect(page.getByTestId('set-toggle-1')).toHaveAttribute('aria-expanded', 'true');

  // The banner's button opens the picker for it.
  await page.getByTestId('set-toggle-1').click();
  await page.getByTestId('claude-pick').click();
  const picker = page.getByRole('dialog');
  await expect(picker).toContainText('Pick a move for “Wall Ball Toss”');
  await picker.getByRole('textbox', { name: 'Search exercises' }).fill('wall sit');
  await pickRow(picker, 'Wall Sit').click();
  await expect(page.getByTestId('set-toggle-1')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('section-1').getByTestId('move-row').nth(2)).toContainText('Wall Sit');
  await expect(page.getByTestId('claude-pick')).toHaveCount(0);
  await expect(page.getByTestId('missing-thumb')).toHaveCount(0);
});

test('a long cue is shown in full; a chip tapped off looks off', async ({ page }) => {
  await signInAs(page, 'annie');
  const cue = 'Hands under shoulders and knees under hips, lift the knees an inch off the floor; crawl forward four steps and back four, keeping the back flat and the hips level the whole time.';
  const code = await encodeLink({ kind: 'exercise', exercise: { name: 'Bear Crawl', category: 'Core', groups: ['Core'], cue } });
  await page.goto(`/#/studio/from-claude/${code}`);
  const form = page.getByRole('dialog');
  const box = form.getByLabel('Coaching cue (one line)');
  await expect(box).toHaveValue(cue);
  // A box that grows: every line of the cue is on screen, nothing scrolled out of sight.
  const fits = (l: typeof box) => l.evaluate((el) => ({ tag: el.tagName, fits: el.scrollHeight <= el.clientHeight + 1, lines: el.clientHeight > 60 }));
  expect(await fits(box)).toEqual({ tag: 'TEXTAREA', fits: true, lines: true });

  // The link set no equipment: every equipment chip is off, and looks it.
  const equipment = form.getByRole('group', { name: 'Equipment' }).getByRole('button');
  for (const chip of await equipment.all()) await expect(chip).toHaveAttribute('aria-pressed', 'false');
  const looks = (name: string) => form.getByRole('button', { name, exact: true }).evaluate((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderColor, s.boxShadow]; });
  const [offFill, offBorder, offRing] = await looks('Wall');
  const bodyweight = form.getByRole('button', { name: 'Bodyweight', exact: true });
  await bodyweight.click();
  await expect(bodyweight).toHaveAttribute('aria-pressed', 'true');
  const [onFill, onBorder, onRing] = await looks('Bodyweight');
  expect([onFill, onBorder, onRing]).not.toEqual([offFill, offBorder, offRing]);
  await bodyweight.click();
  await expect(bodyweight).toHaveAttribute('aria-pressed', 'false');
  // Still under the finger (or the mouse): none of the "on" look, the same outline as any chip that's
  // off (a laptop may add a faint hover tint, never the on fill).
  const [fill, border, ring] = await looks('Bodyweight');
  expect([border, ring]).toEqual([offBorder, offRing]);
  expect(fill).not.toBe(onFill);

  // The same growing box on + New move.
  await form.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'New move' }).click();
  const fresh = page.getByRole('dialog').getByLabel('Coaching cue (one line)');
  await fresh.fill(cue);
  expect(await fits(fresh)).toEqual({ tag: 'TEXTAREA', fits: true, lines: true });
});
