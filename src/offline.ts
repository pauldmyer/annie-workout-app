import type { ArtReviewView } from '../shared/art-review';
import type { ClientAppSettings, PublicPublication, Step } from '../shared/types';
import { CACHES } from '../sw/routes';
import { clipIdsFor, clipUrl } from './timer/voice-clips';
import { loadManifest } from './timer/voice';
import { altOf, artUrl, blockArtId, hasArt, preloadArt } from './ui/art-store';

// What this device keeps for offline, for the ONE person signed in on it:
//  - in IndexedDB: who they are, their Today (class + "Just for you"), and each workout they
//    opened (its frozen snapshot). Saved when it loads; read only when the network is down.
//  - in the "workout" cache (sw/routes.ts): the name clips and pictures of each workout they
//    opened, cached when it opens. The app shell and the approved voice are the service worker's.
//
// Privacy: nothing here outlives the person. Signing out, a session that ends (401), or a
// different person signing in on this device wipes all of it first (forgetEverything). The
// service worker never caches /api responses, and the server sends them as no-store.

export interface SavedMe { id: string; role: 'trainer' | 'client'; name: string; clientId?: string; email?: string; owner?: boolean; app?: ClientAppSettings }
export type SavedPub = PublicPublication & { artReviews?: Record<string, ArtReviewView> };
export interface SavedToday { class: SavedPub[]; mine: SavedPub[]; artReviews?: Record<string, ArtReviewView>; thisWeek?: string[] }

const DB_NAME = 'annie-offline';
const STORE = 'kv';
/** The service worker serves a workout's clips and pictures from here (sw/routes.ts). */
export const WORKOUT_CACHE = CACHES.workout;

let opening: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch((e) => { opening = null; throw e; });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
/** Storage can be unavailable (private browsing, a full disk): offline is then simply off. */
const safely = async <T>(p: () => Promise<T>): Promise<T | undefined> => { try { return await p(); } catch { return undefined; } };
/** Changes run one after another, so "who is signed in" is always settled before anything is saved for them. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(fn: () => Promise<T>): Promise<T | undefined> {
  const next = queue.then(() => safely(fn));
  queue = next;
  return next;
}

/** Wipe everything kept for offline: saved data, and the cached clips and pictures. */
export async function forgetEverything(): Promise<void> {
  await inOrder(wipe);
}
async function wipe() {
  await safely(() => run('readwrite', (s) => { s.clear(); }));
  if (typeof caches !== 'undefined') await safely(() => caches.delete(WORKOUT_CACHE));
}

/**
 * Someone signed in (or the app opened signed in): remember them, and a client's Today as loaded.
 * A different person than last time? Everything of the previous person's is wiped first.
 * One queued step, so anything saved after it (a workout opened straight away) belongs to them.
 */
export async function rememberUser(me: SavedMe, today?: SavedToday): Promise<void> {
  await inOrder(async () => {
    const last = await safely(() => run<SavedMe>('readonly', (s) => s.get('me')));
    if (last && last.id !== me.id) await wipe();
    await run('readwrite', (s) => { s.put(me, 'me'); if (today) s.put(today, 'today'); });
    // A workout Annie moved to another day: the copy saved for offline follows (same id, same snapshot).
    if (today) {
      for (const p of [...today.class, ...today.mine]) {
        const saved = await run<SavedPub>('readonly', (s) => s.get(`pub:${p.id}`));
        if (saved && saved.date !== p.date) await run('readwrite', (s) => s.put({ ...saved, date: p.date, movedFrom: p.movedFrom }, `pub:${p.id}`));
      }
    }
  });
}

async function savePublication(pub: SavedPub): Promise<boolean> {
  return !!(await inOrder(async () => {
    if (!(await run<SavedMe>('readonly', (s) => s.get('me')))) return false; // signed out meanwhile
    await run('readwrite', (s) => s.put(pub, `pub:${pub.id}`));
    return true;
  }));
}

/** One saved workout, for opening it offline. */
export const savedPublication = (id: string) => safely(() => run<SavedPub>('readonly', (s) => s.get(`pub:${id}`)));

/** Everything saved for the person on this device, or null (nobody, or nothing saved). */
export async function savedSession(): Promise<{ me: SavedMe; today?: SavedToday; pubs: SavedPub[] } | null> {
  return (await inOrder(async () => {
    const me = await run<SavedMe>('readonly', (s) => s.get('me'));
    if (!me) return null;
    const today = await run<SavedToday>('readonly', (s) => s.get('today'));
    const keys = ((await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())) ?? []).filter((k): k is string => typeof k === 'string' && k.startsWith('pub:'));
    const pubs = (await Promise.all(keys.map((k) => run<SavedPub>('readonly', (s) => s.get(k))))).filter((p): p is SavedPub => !!p);
    return { me, today, pubs };
  })) ?? null;
}

/** The pictures one workout shows (its moves', and its block items' such as Run). */
const artIdsOf = (steps: readonly Step[]) => [...new Set(steps.flatMap((s) => (s.kind === 'work' ? [s.exerciseId ?? blockArtId(s.name)] : [])).flatMap((id) => [id, altOf(id)]))].filter(hasArt);

/** The clips and pictures one workout needs (URLs), from its steps. */
export async function workoutFiles(steps: readonly Step[]): Promise<string[]> {
  const manifest = await loadManifest();
  const clips = clipIdsFor(steps, manifest).flatMap((id) => { const c = manifest.clips[id]; const u = c && clipUrl(c); return u ? [u] : []; });
  return [...clips, ...artIdsOf(steps).flatMap((id) => { const u = artUrl(id); return u ? [u] : []; })];
}

/**
 * A workout was opened: keep its snapshot, name clips and pictures on this device, so it runs
 * start to finish offline. Resolves true once everything is stored.
 */
export async function keepWorkoutOffline(pub: SavedPub): Promise<boolean> {
  const steps = pub.snapshot.steps as Step[];
  void preloadArt(artIdsOf(steps));
  const [saved, files] = await Promise.all([savePublication(pub), safely(() => workoutFiles(steps))]);
  if (!saved || !files || typeof caches === 'undefined') return false;
  const cached = await safely(async () => {
    const cache = await caches.open(WORKOUT_CACHE);
    await Promise.all(files.map(async (u) => { if (!(await cache.match(u, { ignoreVary: true }))) await cache.add(u); }));
    return true;
  });
  // Signed out while this was downloading: don't leave the files behind.
  if (!(await inOrder(() => run<SavedMe>('readonly', (s) => s.get('me'))))) { await forgetEverything(); return false; }
  return !!cached;
}

/** Settings → Offline: the workouts saved on this device, and roughly how much space they use. */
export async function offlineSummary(): Promise<{ workouts: { id: string; title: string; date: string }[]; bytes: number }> {
  const saved = await savedSession();
  const pubs = saved?.pubs ?? [];
  let bytes = pubs.reduce((n, p) => n + JSON.stringify(p).length, 0) + (saved?.today ? JSON.stringify(saved.today).length : 0);
  if (typeof caches !== 'undefined') {
    await safely(async () => {
      const cache = await caches.open(WORKOUT_CACHE);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        const len = Number(res?.headers.get('content-length') ?? 0);
        bytes += len || (res ? (await res.clone().arrayBuffer()).byteLength : 0);
      }
    });
  }
  const workouts = pubs.map((p) => ({ id: p.id, title: p.snapshot.title, date: p.date })).sort((a, b) => b.date.localeCompare(a.date));
  return { workouts, bytes };
}

/**
 * Settings → Offline → "Clear saved workouts": the saved workouts, Today's saved copy, and their
 * clips and pictures. The person stays signed in; anything they open again is saved again.
 */
export async function clearSavedWorkouts(): Promise<void> {
  await inOrder(async () => {
    const keys = ((await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())) ?? []).filter((k) => typeof k === 'string' && (k.startsWith('pub:') || k === 'today'));
    await run('readwrite', (s) => { for (const k of keys) s.delete(k); });
    if (typeof caches !== 'undefined') await safely(() => caches.delete(WORKOUT_CACHE));
  });
}
