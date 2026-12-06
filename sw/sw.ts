// The service worker: makes the app installable and lets a workout run offline.
// Built by scripts/vite/pwa.ts into /sw.js (one plain script), with this version's shell list.
//
//  - Installing a version downloads its shell (__SHELL__): the page, its scripts and styles, the
//    approved voice (voice.js, phone-audio.js, voice-track-time.js, "That's halfway."), the
//    name-clip list and the icons. Not the 124 name clips and not the pictures: those are cached
//    per workout, when a workout opens (src/offline.ts), in the "workout" cache.
//  - Voice files are stored and served exactly as the server sent them: never transformed,
//    re-encoded or rebuilt (check: e2e/pwa.spec.ts compares the bytes with the files).
//  - /api/* is never touched (sw/routes.ts): signed-in data is never cached here.
//  - A new version waits. The page tells it to take over only at a safe moment, never while
//    a timer is running (src/pwa/register.ts).

import { CACHES, SHELL_PREFIX, strategyFor, type Strategy } from './routes';

declare const self: ServiceWorkerGlobalScope;
declare const __SHELL__: string[];
declare const __VERSION__: string;

const SHELL = new Set(__SHELL__);
const SHELL_CACHE = CACHES.shell(__VERSION__);
/** A page load waits this long for the network before opening the installed app. */
const PAGE_TIMEOUT_MS = 4000;
/**
 * Every file here is public and static. Servers add "Vary: Origin", and the app's own module
 * script and stylesheet are requested with an Origin header (crossorigin) while the install
 * fetched them without one: ignore Vary, or nothing would match offline.
 */
const MATCH: CacheQueryOptions = { ignoreVary: true };

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache: the shell is exactly what the server has now.
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(__SHELL__.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      // Older versions' shells, and build files that belonged to them. The workout cache stays.
      if ((name.startsWith(SHELL_PREFIX) && name !== SHELL_CACHE) || name === CACHES.assets) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const r = event.request;
  const strategy = strategyFor({ url: r.url, method: r.method, mode: r.mode, origin: self.location.origin }, SHELL);
  if (strategy !== 'pass') event.respondWith(answer(strategy, r));
});

async function answer(strategy: Exclude<Strategy, 'pass'>, req: Request): Promise<Response> {
  switch (strategy) {
    case 'page': return page(req);
    case 'shell': return (await caches.match(req, { ...MATCH, cacheName: SHELL_CACHE })) ?? fetch(req);
    case 'asset': return cacheFirst(CACHES.assets, req);
    case 'workout': return cacheFirst(CACHES.workout, req);
    case 'fresh': return fresh(req);
  }
}

/** From the cache, else the network; a complete answer (200) is kept, byte for byte. */
async function cacheFirst(name: string, req: Request): Promise<Response> {
  const cache = await caches.open(name);
  const hit = await cache.match(req, MATCH);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200) await cache.put(req, res.clone());
  return res;
}

/** The network first; offline, the last copy kept (the installed one at first). Used for the name-clip list. */
async function fresh(req: Request): Promise<Response> {
  try {
    const res = await fetch(req);
    if (res.status === 200) await (await caches.open(CACHES.assets)).put(req, res.clone());
    return res;
  } catch (e) {
    const kept = await caches.match(req, MATCH);
    if (kept) return kept;
    throw e;
  }
}

/** Always the newest app when online; the installed app (this version's shell) when not. */
async function page(req: Request): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const offline = new Promise<'offline'>((resolve) => { timer = setTimeout(() => resolve('offline'), PAGE_TIMEOUT_MS); });
  try {
    const res = await Promise.race([fetch(req), offline]);
    if (res !== 'offline') return res;
  } catch { /* no connection */ } finally { clearTimeout(timer); }
  const shell = await caches.match('/', { ...MATCH, cacheName: SHELL_CACHE });
  if (!shell) return fetch(req);
  // Safari refuses a page answer that was redirected; give it a plain copy of the installed page.
  return shell.redirected ? new Response(shell.body, { status: shell.status, statusText: shell.statusText, headers: shell.headers }) : shell;
}
