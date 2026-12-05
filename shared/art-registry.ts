import { ArtData } from './schema';
import type { ArtData as Art } from './types';

// Every picture file (shared/art/<exercise-id>.json), loaded at build time and keyed by exercise id.
// Works in the app (Vite) and in tests (Vitest). The server never needs the drawings.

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

/**
 * A short fingerprint of what the picture LOOKS like (pose, view, gear, props, timing). Annie's
 * review is saved with it, so a redrawn picture reads as "pending" again without touching saved data.
 * Editing only the note or the review notes keeps the version.
 */
export function artVersion(a: Art): string {
  const look = JSON.stringify([a.view, a.facing, a.sides, a.tempo, a.loop, a.still, a.gear, a.props, a.caption, a.foreshorten, a.behind, a.straight, a.light, a.keys]);
  let h = 0x811c9dc5;
  for (let i = 0; i < look.length; i++) { h ^= look.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
/** Block items (Run, Farmer Carry, Plank…) show a picture by their name, case-insensitively. */
const byBlockItem = new Map([...ART.values()].flatMap((a) => (a.blockItems ?? []).map((n) => [n.trim().toLowerCase(), a.exerciseId] as const)));
export const blockArtId = (itemName?: string) => (itemName ? byBlockItem.get(itemName.trim().toLowerCase()) : undefined);
/** Pictures that belong to a block item rather than an exercise (block-run.json…). */
export const isBlockArt = (id: string) => id.startsWith('block-');

export const versionOf = (exerciseId: string) => { const a = ART.get(exerciseId); return a ? artVersion(a) : undefined; };
