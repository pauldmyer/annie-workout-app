import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { clipIdsFor, clipUrl, withBuiltins, type ClipManifest } from '../src/timer/voice-clips';
import { recordCues, signInAs, switchTo } from './helpers';

// The installable app and offline use, on the production build (its service worker only exists
// there): playwright.config.ts builds dist-e2e/ and serves it with the memory API. Runs on an
// iPhone (WebKit) and a desktop browser.

const ROOT = new URL('../', import.meta.url);
const file = (path: string) => readFileSync(new URL(path, ROOT));
const sha = (b: Buffer | Uint8Array) => createHash('sha256').update(b).digest('hex');
const MANIFEST = withBuiltins(JSON.parse(file('public/timer/names/manifest.json').toString()) as ClipManifest);
/** The approved voice files: precached with the app, served byte for byte. */
const VOICE_FILES = ['/timer/voice.js', '/timer/phone-audio.js', '/timer/voice-track-time.js', '/timer/thats-halfway.wav'];

type Step = { kind: string; name: string; exerciseId?: string };
type Pub = { id: string; snapshot: { title: string; steps: Step[] } };

/** The service worker is installed and controls this page. */
const appInstalled = (page: Page) => page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30_000 });
/** Maya's private workout ("Just for you") from the API, while online. */
const mayasWorkout = async (page: Page) => ((await (await page.request.get('/api/today')).json()) as { mine: Pub[] }).mine[0]!;

/** What's saved for offline in IndexedDB (keys), without creating the database if it isn't there. */
const savedKeys = (page: Page) => page.evaluate(async () => {
  if (!(await indexedDB.databases()).some((d) => d.name === 'annie-offline')) return [];
  return new Promise<string[]>((resolve, reject) => {
    const r = indexedDB.open('annie-offline');
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('kv')) { db.close(); resolve([]); return; }
      const q = db.transaction('kv').objectStore('kv').getAllKeys();
      q.onsuccess = () => { db.close(); resolve(q.result.map(String)); };
    };
  });
});
/** The paths (with query) held in one cache, or [] if that cache doesn't exist. */
const cached = (page: Page, name: string) => page.evaluate(async (n) => {
  if (!(await caches.has(n))) return [];
  return (await (await caches.open(n)).keys()).map((r) => { const u = new URL(r.url); return u.pathname + u.search; });
}, name);
const cacheNames = (page: Page) => page.evaluate(() => caches.keys());
/** SHA-256 of what the page gets for a URL (through the service worker). */
const pageSha = (page: Page, url: string) => page.evaluate(async (u) => {
  const res = await fetch(u);
  const h = await crypto.subtle.digest('SHA-256', await res.arrayBuffer());
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}, url);

test('installable: manifest, icons and theme; Studio and the name clips are not part of the install', async ({ page }) => {
  const res = await page.request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ name: 'Annie Exercises', short_name: 'Annie Exercises', display: 'standalone', start_url: '/', scope: '/', theme_color: '#1f2b1d' });
  for (const [src, size] of [['/icons/icon-192.v2.png', 192], ['/icons/icon-512.v2.png', 512], ['/icons/icon-maskable-512.v2.png', 512], ['/icons/apple-touch-icon.v2.png', 180]] as const) {
    const png = await page.request.get(src);
    expect(png.headers()['content-type'], src).toBe('image/png');
    const b = await png.body();
    expect([b.readUInt32BE(16), b.readUInt32BE(20)], src).toEqual([size, size]); // PNG width, height
  }
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);

  await signInAs(page, 'maya');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icons/apple-touch-icon.v2.png');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1f2b1d');
  // The name under the Home Screen icon (iPhone reads this; Android and desktop read the manifest).
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Annie Exercises');
  await expect(page).toHaveTitle('Annie Exercises');
  // A dark status bar on the iPhone Home Screen; every screen starts below it (src/styles.css → --safe-top).
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'black-translucent');
  await appInstalled(page);
  const shellName = (await cacheNames(page)).find((n) => n.startsWith('annie-shell-'))!;
  const shell = await cached(page, shellName);
  expect(shell).toEqual(expect.arrayContaining(['/', ...VOICE_FILES, '/timer/names/manifest.json', '/manifest.webmanifest']));
  expect(shell.filter((p) => /\/timer\/names\/.+\.wav/.test(p))).toEqual([]); // no name clips up front
  expect(shell.filter((p) => /art-|StudioApp/.test(p))).toEqual([]); // no pictures, no Studio
});

test('clients never download Studio code; Annie does', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname); });
  await signInAs(page, 'maya');
  const pub = await mayasWorkout(page);
  await page.goto(`/#/workout/${pub.id}`);
  await expect(page.getByRole('heading', { name: pub.snapshot.title })).toBeVisible();
  await page.goto(`/#/play/${pub.id}`);
  await expect(page.getByTestId('pl-start')).toBeVisible();
  expect(scripts.filter((s) => s.includes('StudioApp'))).toEqual([]);
  // Annie, on a fresh page: her Studio loads its own bundle.
  const studio = await page.context().newPage();
  studio.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname); });
  await signInAs(studio, 'annie');
  expect(scripts.filter((s) => s.includes('StudioApp')).length).toBe(1);
});

test('a workout opened online runs offline from start to finish: every cue, its clips and pictures from the cache', async ({ page, context }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' }); // still pictures: fewer animation frames to fake
  const voice = await recordCues(page);
  await page.clock.install();
  await signInAs(page, 'maya');
  await appInstalled(page);
  const pub = await mayasWorkout(page);
  const work = pub.snapshot.steps.filter((s) => s.kind === 'work');

  // Opening the timer online keeps the workout on the device.
  await page.goto(`/#/play/${pub.id}`);
  await expect(page.getByTestId('offline-ready')).toBeVisible();
  expect(await savedKeys(page)).toEqual(expect.arrayContaining(['me', 'today', `pub:${pub.id}`]));
  // Exactly its clips (and "Starting in ten seconds."), and its pictures: not all 124 clips.
  const clips = clipIdsFor(pub.snapshot.steps, MANIFEST).flatMap((id) => { const u = clipUrl(MANIFEST.clips[id]!); return u ? [u] : []; });
  const pictures = [...new Set(work.flatMap((s) => (s.exerciseId && existsSync(new URL(`shared/art/${s.exerciseId}.json`, ROOT)) ? [s.exerciseId] : [])))];
  const kept = await cached(page, 'annie-workout');
  expect(kept.filter((p) => p.startsWith('/timer/names/')).sort()).toEqual([...clips].sort());
  for (const id of pictures) expect(kept.some((p) => p.startsWith(`/assets/art-${id}-`)), id).toBe(true);
  expect(clips.length).toBeLessThan(40);

  // Airplane mode, and the app is opened again from scratch.
  await context.setOffline(true);
  const failed: string[] = [];
  page.on('requestfailed', (r) => { if (!new URL(r.url()).pathname.startsWith('/api/')) failed.push(r.url()); });
  await page.reload();
  await expect(page.getByTestId('player')).toBeVisible();
  await expect(page.locator('.pl-first')).toContainText(work[0]!.name);
  await expect(page.getByTestId('offline-ready')).toBeVisible();
  await page.getByTestId('pl-start').click();
  await expect(page.getByTestId('phase')).toHaveText('Starting in');
  // The voice decodes in real time (the 1 MB approved file); its 2.5 s allowance runs on the fake
  // clock. So let it finish before moving the clock: "Starting in ten seconds." means it's ready.
  await expect.poll(voice.cues, { timeout: 20_000 }).toEqual(['startingIn']);
  // Every voice asset this workout needs loaded offline: one "Start <name>." per move, the lead-in, halfway.
  const names = [...new Set(work.map((s) => s.name))];
  expect(await voice.assetKeys()).toEqual(expect.arrayContaining(['startingIn', 'halfway', 'done', ...names.map((n) => `start:${n}`)]));

  for (let i = 0; i < 70 && !(await page.getByRole('heading', { name: 'All done!' }).isVisible()); i++) await page.clock.runFor(60_000);
  await expect(page.getByRole('heading', { name: 'All done!' })).toBeVisible();
  const cues = await voice.cues();
  expect(cues[0]).toBe('startingIn');
  // Each work interval opened with its own recorded name, in order, and the end was announced.
  const opened = cues.flatMap((c) => c.split('+')).filter((k) => k === 'start' || k.startsWith('start:'));
  expect(opened).toEqual(work.map((s) => `start:${s.name}`));
  expect(cues.at(-1)).toContain('done');
  expect(await voice.spoken()).toBe(0); // never a browser voice
  expect(failed).toEqual([]); // nothing the workout needed was missing

  // Served from the cache byte for byte: the approved voice, and this workout's clips.
  for (const url of [...VOICE_FILES, ...clips]) {
    expect(await pageSha(page, url), url).toBe(sha(file('public' + url.replace(/\?.*$/, ''))));
  }
});

test('signing out clears that person’s saved workouts; the next person never sees them, even offline', async ({ page, context }) => {
  await signInAs(page, 'maya');
  await appInstalled(page);
  const pub = await mayasWorkout(page);
  await page.goto(`/#/workout/${pub.id}`);
  await expect(page.getByTestId('offline-ready')).toBeVisible();
  expect(await savedKeys(page)).toContain(`pub:${pub.id}`);
  expect((await cached(page, 'annie-workout')).length).toBeGreaterThan(0);

  await page.goto('/#/today');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect(await savedKeys(page)).toEqual([]);
  expect(await cacheNames(page)).not.toContain('annie-workout');
  expect((await cacheNames(page)).some((n) => n.startsWith('annie-shell-'))).toBe(true); // the app itself stays installed

  // Jordan signs in on the same phone, then goes offline.
  await switchTo(page, 'jordan');
  await expect(page.getByText('Hi, Jordan')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('offline-note')).toBeVisible();
  await expect(page.getByText('Hi, Jordan')).toBeVisible();
  await expect(page.getByText(pub.snapshot.title)).toHaveCount(0);
  await page.goto(`/#/play/${pub.id}`);
  await expect(page.getByRole('heading', { name: 'Workout not found' })).toBeVisible();
});

test('someone else signing in without signing out first also wipes the previous person’s data', async ({ page, context }) => {
  await signInAs(page, 'maya');
  await appInstalled(page);
  const pub = await mayasWorkout(page);
  await page.goto(`/#/play/${pub.id}`);
  await expect(page.getByTestId('offline-ready')).toBeVisible();
  await switchTo(page, 'jordan'); // the session is replaced; Maya never signed out
  await expect(page.getByText('Hi, Jordan')).toBeVisible();
  await expect.poll(() => savedKeys(page)).not.toContain(`pub:${pub.id}`);
  expect(await cacheNames(page)).not.toContain('annie-workout');
  await context.setOffline(true);
  await page.goto(`/#/play/${pub.id}`);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Workout not found' })).toBeVisible();
});

test('a new version never reloads a running timer: it waits, then offers a quiet Reload', async ({ page }) => {
  const swFile = new URL('dist-e2e/sw.js', ROOT);
  const original = readFileSync(swFile, 'utf8');
  try {
    await signInAs(page, 'maya');
    await appInstalled(page);
    const before = await page.evaluate(() => navigator.serviceWorker.controller!.scriptURL);
    await page.getByTestId('workout-card').first().getByTestId('start').click();
    await page.getByTestId('pl-start').click();
    await expect(page.getByTestId('phase')).toHaveText('Starting in');
    await page.evaluate(() => { (window as unknown as { __samePage: boolean }).__samePage = true; });

    // A new version is published while the timer runs.
    const version = /version ([0-9a-f]{12})/.exec(original)![1]!;
    writeFileSync(swFile, original.replaceAll(version, 'e2e000update'));
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting, null, { timeout: 30_000 });

    // It waits: same page, the timer keeps going, no banner over the workout.
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (window as unknown as { __samePage?: boolean }).__samePage)).toBe(true);
    await expect(page.getByTestId('phase')).not.toHaveText('Paused');
    await expect(page.getByTestId('update-ready')).toHaveCount(0);
    await page.getByTestId('toggle').click(); // paused counts as running too
    await expect(page.getByTestId('phase')).toHaveText('Paused');
    await page.waitForTimeout(500);
    await expect(page.getByTestId('update-ready')).toHaveCount(0);
    await page.getByTestId('back').click(); // Back moves the position and stays paused: still mid-workout
    await expect(page.getByTestId('phase')).toHaveText('Paused');
    await page.waitForTimeout(500);
    await expect(page.getByTestId('update-ready')).toHaveCount(0);

    // Leaving the workout is a safe moment: a quiet offer, still no reload by itself.
    await page.getByRole('button', { name: 'Close timer' }).click();
    await page.getByTestId('leave-workout-yes').click();
    await expect(page.getByTestId('update-ready')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __samePage?: boolean }).__samePage)).toBe(true);

    // The person taps Reload: the new version takes over.
    await page.getByTestId('update-reload').click();
    await page.waitForFunction(() => !(window as unknown as { __samePage?: boolean }).__samePage, null, { timeout: 30_000 });
    await expect(page.getByTestId('workout-card').first()).toBeVisible();
    await expect.poll(() => cacheNames(page)).toContain('annie-shell-e2e000update');
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(before);
    await expect(page.getByTestId('update-ready')).toHaveCount(0);
  } finally {
    writeFileSync(swFile, original);
  }
});
