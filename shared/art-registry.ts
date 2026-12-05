import { ArtData } from './schema';
import type { ArtData as Art } from './types';
import { artVersion, blockItemKey } from './art-version';

export { artVersion };

// Every picture file (shared/art/<exercise-id>.json), loaded at build time and keyed by exercise id.
// For Studio (its own chunk), the scripts and the tests. Client screens never import this file:
// they load one picture at a time through src/ui/art-store.ts. The server never needs the drawings.

const files = import.meta.glob('./art/*.json', { eager: true, import: 'default' });

/** Parse one picture file (applies the schema's defaults). Throws with the file's id if it's malformed. */
export function parseArt(raw: unknown): Art {
  return ArtData.parse(raw);
}

// A malformed file is skipped (and logged) rather than breaking every screen; shared/art.test.ts fails on it.
export const ART: ReadonlyMap<string, Art> = new Map(Object.entries(files).flatMap(([path, raw]) => {
  const r = ArtData.safeParse(raw);
  if (!r.success) { console.error(`[art] ${path} is not a valid picture file and is skipped`, r.error.issues); return []; }
  return [[r.data.exerciseId, r.data] as const];
}));
export const hasArt = (exerciseId?: string): exerciseId is string => !!exerciseId && ART.has(exerciseId);

/** Block items (Run, Farmer Carry, Plank…) show a picture by their name, case-insensitively. */
const byBlockItem = new Map([...ART.values()].flatMap((a) => (a.blockItems ?? []).map((n) => [blockItemKey(n), a.exerciseId] as const)));
export const blockArtId = (itemName?: string) => (itemName ? byBlockItem.get(blockItemKey(itemName)) : undefined);
/** Pictures that belong to a block item rather than an exercise (block-run.json…). */
export const isBlockArt = (id: string) => id.startsWith('block-');

export const versionOf = (exerciseId: string) => { const a = ART.get(exerciseId); return a ? artVersion(a) : undefined; };
