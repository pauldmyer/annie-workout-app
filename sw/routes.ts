// How the service worker (sw/sw.ts) answers each request. Pure, so it's unit-tested (routes.test.ts).
//
// Privacy rule: nothing signed-in is ever cached here. /api/* always goes to the network, untouched.
// A client's own data for offline (Today, the workouts they opened) lives in IndexedDB, per person,
// and is wiped when they sign out (src/offline.ts).

/** Cache names. The shell cache is per app version; the others outlive versions. */
export const CACHES = {
  /** The app shell, downloaded when this version installs: page, scripts, styles, the voice, icons. */
  shell: (version: string) => `annie-shell-${version}`,
  /** Other built files (hashed names, never change), fetched when first used: e.g. Studio's bundle. */
  assets: 'annie-assets',
  /** What the workouts opened on this device need offline: name clips and pictures. Cleared on sign-out. */
  workout: 'annie-workout',
} as const;
export const SHELL_PREFIX = 'annie-shell-';

/** Name-clip list: fresh when online, the installed copy offline. */
export const NAMES_MANIFEST = '/timer/names/manifest.json';

export type Strategy =
  /** Not handled: the browser fetches it as if there were no service worker. */
  | 'pass'
  /** A page load: the network first (always the newest app), the installed shell when offline. */
  | 'page'
  /** From the shell cache (installed with this version), else the network. */
  | 'shell'
  /** Hashed build files: from the cache, else the network (then kept). */
  | 'asset'
  /** A workout's clips and pictures: from the workout cache, else the network (then kept). */
  | 'workout'
  /** The network first, the cache when offline. */
  | 'fresh';

export interface RequestInfo { url: string; method: string; mode: string; origin: string }

export function strategyFor(r: RequestInfo, shell: ReadonlySet<string>): Strategy {
  if (r.method !== 'GET') return 'pass';
  const u = new URL(r.url);
  if (u.origin !== r.origin) return 'pass'; // YouTube, Annie's videos in Blob storage: never cached
  const p = u.pathname;
  if (p === '/api' || p.startsWith('/api/')) return 'pass'; // signed-in data: never cached here
  if (r.mode === 'navigate') return 'page';
  if (p === NAMES_MANIFEST) return 'fresh';
  if (p.startsWith('/timer/names/') && p.endsWith('.wav')) return 'workout';
  if (/^\/assets\/art-[^/]+\.json$/.test(p)) return 'workout';
  if (shell.has(p) && !u.search) return 'shell';
  if (p.startsWith('/assets/')) return 'asset';
  return 'pass';
}
