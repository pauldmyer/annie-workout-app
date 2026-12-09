import { describe, expect, test } from 'vitest';
import { ART_INDEX } from 'virtual:art-index';
import { ART, artVersion, blockArtId as fullBlockArtId } from '../../shared/art-registry';
import { artUrl, blockArtId, hasArt, versionOf } from './art-store';

// Client screens use the build-time picture index (scripts/vite/art-index.ts) instead of the
// full set of drawings. It must agree with the drawings exactly, or Annie's reviews would
// attach to the wrong version.
describe('the picture index for client screens', () => {
  test('lists every picture, with the same version as the drawing', () => {
    expect(Object.keys(ART_INDEX).sort()).toEqual([...ART.keys()].sort());
    for (const [id, art] of ART) {
      expect(versionOf(id), id).toBe(artVersion(art));
      expect(hasArt(id)).toBe(true);
      expect(artUrl(id)).toMatch(new RegExp(`${id}\\.json`));
    }
    expect(hasArt('windshield-wipers')).toBe(true); // drawn Dec 8 2026 (A8)
    expect(hasArt('no-such-move')).toBe(false);
    expect(hasArt(undefined)).toBe(false);
  });
  test('block items find the same picture as the full registry', () => {
    for (const name of ['Run', 'run ', 'Farmer Carry', 'Plank', 'Cardio', 'Run or Farmer Carry']) expect(blockArtId(name), name).toBe(fullBlockArtId(name));
  });
});
