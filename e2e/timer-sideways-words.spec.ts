import { expect, test, type Page } from '@playwright/test';
import { signInAs, switchTo } from './helpers';

// Phones held sideways only: each test sets its own phone sizes, so the laptop project would repeat the
// same run (laptops are covered by timer-layout.spec.ts and parity.spec.ts).
test.beforeEach(({}, info) => test.skip(info.project.name.startsWith('desktop'), 'sideways phone sizes; the laptop run would repeat it'));

// Luke's iPhone held sideways (Dec 13 2026): in the 4x2 example, long names ("Lunge-Stance Single-Arm Row",
// "Reverse Lunge + Hammer Curl") with their side note and cue ran off the top and bottom of the move's column:
// the first line under the progress bar, "Next: …" under the controls. Every word of every step must show,
// on the phone timer and the class TV timer, from the lead-in to the last stretch.

/** Everything in the move's column is inside it (nothing clipped at its top or bottom) and above the controls. */
async function wordsFit(page: Page, where: string) {
  const r = await page.evaluate(() => {
    const info = document.querySelector('.player .pl-info:not(.pl-board-wrap)') as HTMLElement | null;
    if (!info) return null;
    const box = info.getBoundingClientRect();
    const controls = document.querySelector('.pl-controls')!.getBoundingClientRect();
    const bad: string[] = [];
    for (const el of Array.from(info.querySelectorAll<HTMLElement>('.pl-label, .pl-move, .pl-side, .pl-cue, .pl-next, [data-testid="pl-art"]'))) {
      const b = el.getBoundingClientRect();
      if (b.height === 0) continue;
      if (b.top < box.top - 1 || b.bottom > box.bottom + 1 || b.bottom > controls.top + 1 || b.top < 0) bad.push(`${el.className || el.dataset.testid}: "${el.textContent?.slice(0, 40)}" ${Math.round(b.top)}–${Math.round(b.bottom)} in ${Math.round(box.top)}–${Math.round(box.bottom)}, controls at ${Math.round(controls.top)}`);
    }
    return { bad };
  });
  if (!r) return;
  expect(r.bad, `${where}: cut off`).toEqual([]);
}

/** iPhones with a Dynamic Island keep about 59 px clear on both sides when held sideways, and 21 px at the
 *  bottom (env(safe-area-inset-*)). Chrome has no notch, so the same padding is put on the timer by hand. */
const NOTCH = '.player { padding-left: 59px !important; padding-right: 59px !important; padding-bottom: 21px !important; }';

async function walk(page: Page, label: string, notch: boolean) {
  if (notch) await page.addStyleTag({ content: NOTCH });
  await page.getByTestId('pl-start').click();
  // The lead-in, then every step to the end (Skip moves on; the 4x2 example has well under 150 steps).
  for (let i = 0; i < 150; i++) {
    const phase = await page.getByTestId('phase').textContent();
    const move = await page.getByTestId('move').textContent().catch(() => '');
    await wordsFit(page, `${label}, step ${i} (${phase}: ${move})`);
    const skip = page.getByTestId('skip');
    if (!(await skip.isVisible()) || (await skip.isDisabled())) break;
    await skip.click();
    if (await page.locator('.player.is-done').count()) break;
  }
}

for (const [name, size, notch] of [['iPhone 15', { width: 852, height: 393 }, true], ['iPhone 15 Pro Max', { width: 932, height: 430 }, true], ['iPhone SE', { width: 667, height: 375 }, false]] as const) {
  test(`every word of the 4x2 example fits a sideways ${name} (phone and class TV)`, async ({ page }) => {
    test.setTimeout(240_000);
    await signInAs(page, 'annie');
    await page.getByTestId('template-4x2').click(); await page.getByTestId('example-4x2').click();
    await page.getByTestId('preview-publish').click();
    await page.getByTestId('day-today').click();
    await page.getByTestId('publish').click();
    await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();

    await switchTo(page, 'maya');
    const card = page.getByTestId('workout-card').filter({ hasText: 'Back, Biceps & Legs' }).first();
    const id = (await card.locator('a').first().getAttribute('href'))!.split('/').pop()!;
    await page.setViewportSize(size);
    await page.goto(`/#/play/${id}`);
    await walk(page, `${name}, phone timer`, notch);

    await switchTo(page, 'annie');
    await page.goto(`/#/tv/${id}`);
    await walk(page, `${name}, class TV`, notch);
  });
}

// Luke, Dec 13 2026: "make sure this never happens on any exercise and the or ones". One workout with every
// move in Annie's bank, alone and as an "or" choice (each one paired with the move whose name is longest,
// the hardest case), sent to the class; then every step of it, on the phone timer and the class TV, at each
// sideways size. Checked inside the page, a step at a time, so the 600-odd steps take seconds.
type Ex = { id: string; name: string; oneOff?: boolean };

async function sendEveryMove(page: Page): Promise<string> {
  const bank = ((await (await page.request.get('/api/exercises')).json()) as Ex[]).filter((e) => !e.oneOff);
  expect(bank.length).toBeGreaterThan(100);
  const longest = [...bank].sort((a, b) => b.name.length - a.name.length);
  const partner = (e: Ex) => (e.id === longest[0]!.id ? longest[1]! : longest[0]!);
  const chunks = <T,>(l: T[]) => Array.from({ length: Math.ceil(l.length / 50) }, (_, i) => l.slice(i * 50, i * 50 + 50));
  let n = 0;
  const set = (name: string, moves: { exerciseId: string; or?: string }[]) => ({ id: `sec_all${n}`, name, kind: 'circuit', rounds: 1, after: null, moves: moves.map((m) => ({ id: `mv_all${n++}`, ...m })) });
  const sections = [
    ...chunks(bank.map((e) => ({ exerciseId: e.id }))).map((m, i) => set(`Every move ${i + 1}`, m)),
    ...chunks(bank.map((e) => ({ exerciseId: e.id, or: partner(e).id }))).map((m, i) => set(`Every "or" ${i + 1}`, m)),
  ];
  const id = 'w_everymove';
  const workout = { id, title: 'Every move, sideways', focus: [], work: 45, rest: 15, warmup: null, sections, closing: null, origin: 'e2e', updatedAt: new Date().toISOString(), publishedVersion: 0, dirty: true, revision: 0 };
  const saved = await page.request.put(`/api/workouts/${id}`, { data: workout });
  expect(saved.ok(), await saved.text()).toBe(true);
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const pub = await page.request.post(`/api/workouts/${id}/publish`, { data: { audience: { type: 'class' }, date: today, idempotencyKey: 'everymove' } });
  expect(pub.ok(), await pub.text()).toBe(true);
  return ((await pub.json()) as { id: string }).id;
}

/** Every step, inside the page: what's cut off (as in wordsFit), and how many steps were checked. */
async function walkInPage(page: Page, where: string): Promise<{ steps: number; bad: string[] }> {
  // On GitHub's iPhone run (Dec 2026) Start sometimes never appeared and the test sat for its whole limit,
  // twice. Wait a fair while, and if it still isn't there, say what the screen shows instead.
  const start = page.getByTestId('pl-start');
  try {
    await start.waitFor({ timeout: 30_000 });
  } catch {
    const shown = (await page.locator('body').innerText().catch(() => '(no page)')).replace(/\s+/g, ' ').slice(0, 600);
    throw new Error(`${where}: no Start button after 30 s. The page (${page.url()}) shows: ${shown}`);
  }
  await start.click();
  await expect(page.getByTestId('move')).toBeVisible();
  return page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const bad: string[] = [];
    let steps = 0;
    for (; steps < 2000; steps++) {
      await frame();
      const info = document.querySelector('.player .pl-info:not(.pl-board-wrap)') as HTMLElement | null;
      if (info) {
        const box = info.getBoundingClientRect();
        const controls = document.querySelector('.pl-controls')!.getBoundingClientRect();
        for (const el of Array.from(info.querySelectorAll<HTMLElement>('.pl-label, .pl-move, .pl-side, .pl-cue, .pl-next, [data-testid="pl-art"]'))) {
          const b = el.getBoundingClientRect();
          if (b.height === 0) continue;
          if (b.top < box.top - 1 || b.bottom > box.bottom + 1 || b.bottom > controls.top + 1 || b.top < 0) {
            const phase = document.querySelector('[data-testid="phase"]')?.textContent;
            const move = document.querySelector('[data-testid="move"]')?.textContent;
            bad.push(`step ${steps} (${phase}: ${move}): ${el.className || el.dataset.testid} "${el.textContent?.slice(0, 30)}"`);
            break;
          }
        }
      }
      const skip = document.querySelector<HTMLButtonElement>('[data-testid="skip"]');
      if (!skip || skip.disabled || document.querySelector('.player.is-done')) break;
      skip.click();
    }
    return { steps, bad };
  });
}

// One test per phone size (Dec 18 2026): as one test the four took up to 5 minutes on the iPhone run and
// were dealt to a single machine; apart, each takes well under a minute and they spread across machines.
for (const [name, size, notch] of [['iPhone 15', { width: 852, height: 393 }, true], ['iPhone 15 Pro Max', { width: 932, height: 430 }, true], ['iPhone SE', { width: 667, height: 375 }, false], ['4-inch iPhone SE', { width: 568, height: 320 }, false]] as const) {
  test(`every move in her bank, alone and as an "or" choice, fits a sideways ${name} (phone timer and class TV)`, async ({ page }) => {
    test.setTimeout(120_000);
    await signInAs(page, 'annie');
    const id = await sendEveryMove(page);
    await page.setViewportSize(size);
    for (const [who, path] of [['maya', `/#/play/${id}`], ['annie', `/#/tv/${id}`]] as const) {
      const where = `${name}, ${who === 'maya' ? 'phone timer' : 'class TV'}`;
      await switchTo(page, who);
      await page.goto(path);
      if (notch) await page.addStyleTag({ content: NOTCH });
      const r = await walkInPage(page, where);
      expect(r.steps, `${where}: walked the whole workout`).toBeGreaterThan(500);
      expect(r.bad, `${where}: cut off`).toEqual([]);
    }
  });
}
