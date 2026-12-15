import { expect, type Page } from '@playwright/test';

// Who a test acts as. Every spec signs in through here, so the specs don't care how
// signing in works (prototype "View as" bar today, the dev-only login helper later).
export type Who = 'annie' | 'maya' | 'jordan';

const CLIENT_IDS: Record<Exclude<Who, 'annie'>, string> = { maya: 'c_maya', jordan: 'c_jordan' };

/** Dev-only API (mounted by `npm run dev` / the Playwright server, never in production). */
export async function devLogin(page: Page, who: Who) {
  let userId: string;
  if (who === 'annie') {
    const users = (await (await page.request.get('/api/dev/users')).json()) as { id: string; role: string }[];
    userId = users.find((u) => u.role === 'trainer')!.id;
  } else userId = CLIENT_IDS[who];
  const r = await page.request.post('/api/dev/login', { data: { userId } });
  expect(r.ok()).toBe(true);
}

/**
 * Fresh demo data, signed in as `who`, landing on their home screen. A test that pins the browser's
 * clock passes the same day as `today`, so the server seeds "today's" workouts on that day too.
 */
export async function signInAs(page: Page, who: Who, opts: { today?: string } = {}) {
  expect((await page.request.post('/api/dev/seed', { data: opts.today ? { today: opts.today } : {} })).ok()).toBe(true);
  await devLogin(page, who);
  if (who === 'annie') {
    await page.goto('/#/studio');
    await expect(page.getByRole('heading', { name: 'Build a workout', exact: true })).toBeVisible();
    return;
  }
  await page.goto('/#/today');
  await expect(page.getByTestId('workout-card').first()).toBeVisible();
}

/** Switch to another person in the same browser (replaces the session cookie). */
export async function switchTo(page: Page, who: Who) {
  await devLogin(page, who);
  await page.goto('/#/today');
  await page.reload();
}

/** The last email the dev server "sent" to `to` (printed to the terminal, never sent). */
export async function lastEmail(page: Page, to: string) {
  const sent = (await (await page.request.get('/api/dev/outbox')).json()) as { to: string; text: string }[];
  return [...sent].reverse().find((e) => e.to === to)!;
}

/** Counts real taps so the "copy, swap two, publish in 9 taps" claim stays honest. */
export function tapCounter() {
  let n = 0;
  return {
    async tap(locator: ReturnType<Page['locator']>) {
      n++;
      await locator.click();
    },
    get count() { return n; },
  };
}

/** A picker row by Annie's exact move name. */
export function pickRow(scope: Page | ReturnType<Page['locator']>, name: string) {
  const page = 'page' in scope ? scope.page() : scope;
  return scope.getByTestId('pick-row').filter({ has: page.locator('strong').getByText(name, { exact: true }) });
}

/**
 * Record every cue the app asks the approved voice to play (and any browser speech, which
 * must stay at zero). Wraps TimerVoice.create as voice.js defines it; voice.js is unchanged.
 * Call before the first page.goto.
 */
export async function recordCues(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cues: string[]; __spoken: number; TimerVoice: unknown };
    w.__cues = [];
    w.__spoken = 0;
    if ('speechSynthesis' in window) window.speechSynthesis.speak = () => { w.__spoken++; };
    let real: unknown;
    Object.defineProperty(window, 'TimerVoice', {
      configurable: true,
      get: () => real,
      set(api: { create: (ctx: AudioContext, assets: Record<string, string>) => { announce: (k: string[]) => boolean } }) {
        real = {
          ...api,
          create(ctx: AudioContext, assets: Record<string, string>) {
            const voice = api.create(ctx, assets);
            const announce = voice.announce;
            voice.announce = (keys: string[]) => { w.__cues.push(keys.join('+')); return announce(keys); };
            (w as unknown as { __assetKeys: string[] }).__assetKeys = Object.keys(assets);
            return voice;
          },
        };
      },
    });
  });
  return {
    cues: () => page.evaluate(() => (window as unknown as { __cues: string[] }).__cues),
    assetKeys: () => page.evaluate(() => (window as unknown as { __assetKeys?: string[] }).__assetKeys ?? []),
    spoken: () => page.evaluate(() => (window as unknown as { __spoken: number }).__spoken),
  };
}

/** The "Get ready" lead-in: a 10 s count from the tap, "Starting in ten seconds." over its start. Not part of the workout. */
export const LEAD_IN_MS = 10_000;
/**
 * Stop the fake clock flowing by itself: from here the timer only moves when the test says so
 * (runFor). With the clock left running, a slow machine (GitHub's runners, Dec 2026) drifted a
 * second or more while a test was still looking, and "0:30" became "0:29". Call it just before
 * tapping Start when a test checks exact times; pastLeadIn calls it too.
 */
export async function holdClock(page: Page) {
  // "Just after now" in the page's clock. On a slow runner the page's "now" can already have
  // moved past it before pauseAt runs ("Cannot fast-forward to the past"), so retry a little later.
  for (const ahead of [50, 500, 2_000]) {
    try {
      await page.clock.pauseAt(await page.evaluate((ms) => Date.now() + ms, ahead));
      return;
    } catch (e) {
      if (!String(e).includes('fast-forward to the past') || ahead === 2_000) throw e;
    }
  }
}

/** A workout that opens with its warm-up: the same 10 s, with "Starting warm-up in ten seconds." */
export const WARMUP_LEAD_IN_MS = 10_000;

/** After tapping Start: check the lead-in (either one), then let it run out (fake clock installed). */
export async function pastLeadIn(page: Page) {
  const phase = page.getByTestId('phase');
  await expect(phase).toHaveText(/^Starting (warm-up )?in$/);
  const warmup = (await phase.textContent()) === 'Starting warm-up in';
  await holdClock(page);
  await page.clock.runFor(warmup ? WARMUP_LEAD_IN_MS : LEAD_IN_MS);
  await expect(phase).not.toHaveText(/^Starting (warm-up )?in$/);
}

/** In the builder: set the warm-up (or the closing) to None, for tests about the sets themselves. */
export async function noWarmup(page: Page) {
  await page.getByTestId('warmup-block').click();
  await page.getByRole('dialog').getByRole('button', { name: /^None/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('warmup-block')).toContainText('No warm-up');
}
export async function noClosing(page: Page) {
  await page.getByTestId('closing-block').click();
  await page.getByRole('dialog').getByRole('button', { name: /^None/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('closing-block')).toContainText('No closing block');
}
