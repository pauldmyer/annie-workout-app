import { useEffect, useSyncExternalStore } from 'react';
import { ART_INDEX } from 'virtual:art-index';
import { blockItemKey } from '../../shared/art-version';
import type { ArtData as Art } from '../../shared/types';

// Pictures for client screens, one at a time. The index (built from shared/art/*.json at build
// time, scripts/vite/art-index.ts) says which moves have a picture and its version, without the
// drawings. A picture's data is fetched the first time a screen shows it (about 1 kB each), and a
// workout fetches all of its pictures when it opens, so they're cached for offline (src/offline.ts).
// Studio fills this store with every picture at once (src/studio/StudioApp.tsx): no fetching there.

const INDEX = new Map(Object.entries(ART_INDEX));
const byBlockItem = new Map([...INDEX].flatMap(([id, e]) => (e.blockItems ?? []).map((n) => [blockItemKey(n), id] as const)));

export const hasArt = (exerciseId?: string): exerciseId is string => !!exerciseId && INDEX.has(exerciseId);
/** The version of the picture as drawn now (shared/art-version.ts); Annie's reviews are tied to it. */
export const versionOf = (exerciseId: string) => INDEX.get(exerciseId)?.v;
/** Block items (Run, Farmer Carry, Plank…) show the picture named for them, case-insensitively. */
export const blockArtId = (itemName?: string) => (itemName ? byBlockItem.get(blockItemKey(itemName)) : undefined);
/** Where a picture's data file lives (to cache it for offline). */
export const artUrl = (exerciseId: string) => INDEX.get(exerciseId)?.url;

let loaded: ReadonlyMap<string, Art> = new Map();
const loading = new Map<string, Promise<Art | undefined>>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Studio: every picture is already in its bundle. */
export function primeArt(all: ReadonlyMap<string, Art>) {
  loaded = new Map([...loaded, ...all]);
  emit();
}

/** Fetch one picture (once). Resolves undefined if it has none or it can't load (offline and never cached). */
export function loadArt(id: string): Promise<Art | undefined> {
  const have = loaded.get(id);
  if (have) return Promise.resolve(have);
  const url = artUrl(id);
  if (!url) return Promise.resolve(undefined);
  let p = loading.get(id);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<Art>) : undefined))
      .then((a) => { if (a) { loaded = new Map(loaded).set(id, a); emit(); } return a; })
      .catch(() => undefined)
      .finally(() => loading.delete(id));
    loading.set(id, p);
  }
  return p;
}

/** Every picture loaded so far (a new map after each load), for `useSyncExternalStore` with `subscribeArt`. */
export const artNow = () => loaded;
export const subscribeArt = subscribe;

/** Fetch several pictures (a workout's), for offline. */
export const preloadArt = (ids: Iterable<string>) => Promise.all([...new Set(ids)].filter(hasArt).map(loadArt));

/** The picture's data, or undefined while it loads (the caller keeps its box, so nothing shifts). */
export function useArt(id?: string): Art | undefined {
  const art = useSyncExternalStore(subscribe, () => (id ? loaded.get(id) : undefined));
  useEffect(() => { if (id && !art) void loadArt(id); }, [id, art]);
  return art;
}
