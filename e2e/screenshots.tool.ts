import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { signInAs, type Who } from './helpers';

/**
 * Screenshots of app screens on a phone and a laptop, for showing Paul or Annie a change (the
 * ship-a-change skill). Fresh demo data each time (Maya, Jordan…; Annie as the trainer).
 *
 *   SHOTS="annie /#/studio/clients; maya /#/today" npm run shots
 *
 * Writes /tmp/shots/<n>-<who>-<screen>-<phone|laptop>.png (SHOTS_OUT to change). For a screen that
 * needs taps first (a sheet, a pop-up), write a throwaway e2e/zz-<name>.tmp.spec.ts instead.
 */
const list = (process.env.SHOTS ?? 'annie /#/studio').split(';').map((s) => s.trim()).filter(Boolean)
  .map((s) => { const [who, path] = s.split(/\s+/); return { who: who as Who, path: path ?? '/' }; });
const out = process.env.SHOTS_OUT ?? '/tmp/shots';

test('screenshots', async ({ page }, info) => {
  mkdirSync(out, { recursive: true });
  const size = info.project.name.startsWith('phone') ? 'phone' : 'laptop';
  for (const [i, { who, path }] of list.entries()) {
    await page.goto('about:blank'); // a fresh load for each person
    await signInAs(page, who);
    if (path !== '/') { await page.goto(path); await page.reload(); }
    await page.waitForTimeout(800); // pictures and fades settle
    const name = path.replace(/^\/?#?\/?/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
    const file = `${out}/${i + 1}-${who}-${name}-${size}.png`;
    await page.screenshot({ path: file, fullPage: true });
    console.log(file);
  }
});
