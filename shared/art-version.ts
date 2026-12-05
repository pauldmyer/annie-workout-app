import type { ArtData as Art } from './types';

/**
 * A short fingerprint of what the picture LOOKS like (pose, view, gear, props, timing). Annie's
 * review is saved with it, so a redrawn picture reads as "pending" again without touching saved data.
 * Editing only the note or the review notes keeps the version.
 *
 * Its own module (no file loading) so the build can use it too: the app's picture index
 * (scripts/vite/art-index.ts) computes each picture's version at build time.
 */
export function artVersion(a: Art): string {
  const look = JSON.stringify([a.view, a.facing, a.sides, a.tempo, a.loop, a.still, a.gear, a.props, a.caption, a.foreshorten, a.behind, a.straight, a.light, a.keys]);
  let h = 0x811c9dc5;
  for (let i = 0; i < look.length; i++) { h ^= look.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** Block items (Run, Farmer Carry, Plank…) are matched to a picture by name, ignoring case and spaces at the ends. */
export const blockItemKey = (name: string) => name.trim().toLowerCase();
