import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

// Making a new move (Luke, Dec 21 2026): from the workout builder without leaving it, and on an iPhone
// the keyboard neither opens by itself nor pushes the New move sheet off the screen.

const isPhone = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);

test('a move that isn’t in her exercises is made right in the workout builder, and goes in the workout', async ({ page }) => {
  await signInAs(page, 'annie');
  await page.getByTestId('template-blank').click();
  await page.getByTestId('add-0').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('pick-create')).toHaveText('Create a new move');
  await dialog.getByLabel('Search exercises').fill('Zebra Hop');
  await expect(dialog.getByTestId('pick-create')).toHaveText('Create “Zebra Hop”');
  await dialog.getByTestId('pick-create').click();

  await expect(dialog.getByRole('heading', { name: 'New move' })).toBeVisible();
  const name = dialog.getByTestId('move-name');
  await expect(name).toHaveValue('Zebra Hop');
  // On a phone the keyboard waits for a tap in a box; on a laptop the cursor is ready in Name.
  if (await isPhone(page)) await expect(name).not.toBeFocused();
  else await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('autocomplete', 'off'); // no "AutoFill Contact" bar over the keyboard

  await dialog.getByRole('radio', { name: 'Cardio' }).click();
  await dialog.getByRole('button', { name: 'Legs', exact: true }).click();
  await dialog.getByRole('button', { name: 'Add move' }).click();

  // Back in the picker: it says so, and the new move is picked.
  await expect(dialog.getByTestId('pick-made')).toContainText('“Zebra Hop” is saved to your exercises and picked');
  await expect(dialog.getByTestId('picked-chip')).toHaveText(/Zebra Hop/);
  await page.getByTestId('add-picked').click();
  await expect(page.getByTestId('section-0').getByTestId('move-row')).toContainText('Zebra Hop');

  // And it's in her exercises for next time.
  await page.getByTestId('add-0').click();
  await page.getByRole('dialog').getByLabel('Search exercises').fill('Zebra');
  await expect(page.getByRole('dialog').getByTestId('pick-row')).toHaveCount(1);
});

test('on an iPhone the keyboard never pushes the New move sheet off the screen', async ({ page }) => {
  test.skip(!test.info().project.use.isMobile, 'An on-screen keyboard exists only on a phone.');
  // Stand in for the iPhone keyboard: the visual viewport shrinks by its height, and iOS may also
  // scroll the page under it (offsetTop). Everything the sheet shows must stay in what's left.
  await page.addInitScript(() => {
    const vv = new EventTarget() as EventTarget & Record<string, unknown>;
    let h = window.innerHeight, top = 0;
    const props: Record<string, () => number> = { height: () => h, width: () => window.innerWidth, offsetTop: () => top, offsetLeft: () => 0, pageTop: () => top, pageLeft: () => 0, scale: () => 1 };
    for (const [k, get] of Object.entries(props)) {
      Object.defineProperty(vv, k, { get });
    }
    Object.defineProperty(window, 'visualViewport', { get: () => vv });
    (window as unknown as { keyboard: (px: number, off?: number) => void }).keyboard = (px, off = 0) => {
      h = window.innerHeight - px - off; top = off;
      vv.dispatchEvent(new Event('resize'));
    };
  });
  await signInAs(page, 'annie');
  await page.goto('/#/studio/exercises');
  await page.getByRole('button', { name: 'New move' }).click();
  const sheet = page.getByRole('dialog');
  const name = sheet.getByLabel('Name (what you call it)');
  await expect(name).not.toBeFocused(); // no keyboard until she taps a box

  const visible = async (off: number, kb: number) => {
    const inner = await page.evaluate(() => window.innerHeight);
    return { top: off, bottom: inner - kb };
  };
  const within = async (what: ReturnType<Page['locator']>, room: { top: number; bottom: number }) => {
    await expect.poll(async () => {
      const r = await what.boundingBox();
      return !!r && r.y >= room.top - 1 && r.y + r.height <= room.bottom + 1;
    }, { timeout: 3000 }).toBe(true);
  };

  for (const off of [0, 120]) {
    // Name, at the top: the sheet shrinks to the room above the keyboard and keeps its title on screen.
    await name.click();
    await page.evaluate((o) => (window as unknown as { keyboard: (px: number, off?: number) => void }).keyboard(336, o), off);
    const room = await visible(off, 336);
    await expect(sheet).toHaveAttribute('data-keyboard', 'up');
    await within(sheet, room);
    await within(sheet.getByRole('heading', { name: 'New move' }), room);
    await within(name, room);
    await name.fill('Zebra Hop');
    await expect(name).toHaveValue('Zebra Hop');

    // The cue, further down: scrolled into view inside the sheet.
    const cue = sheet.getByLabel('Coaching cue (one line)');
    await cue.focus();
    await page.evaluate((o) => (window as unknown as { keyboard: (px: number, off?: number) => void }).keyboard(336, o), off);
    await within(cue, room);
    await cue.fill('Hop side to side.');

    // Keyboard down: the sheet is back to its usual size.
    await cue.blur();
    await page.evaluate(() => (window as unknown as { keyboard: (px: number, off?: number) => void }).keyboard(0, 0));
    await expect(sheet).not.toHaveAttribute('data-keyboard', 'up');
  }
});
