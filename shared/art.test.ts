import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BANK } from './bank';
import { ArtData } from './schema';

// Every picture is a data file: shared/art/<exercise-id>.json.
const dir = new URL('./art/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('picture files', () => {
  test('the original six are data files', () => {
    expect(files.sort()).toEqual(expect.arrayContaining(['bent-over-row.json', 'dumbbell-overhead-press.json', 'glute-bridge-hip-taps.json', 'goblet-squat.json', 'plank-row.json', 'reverse-lunge.json']));
  });
  test.each(files)('%s is valid, named after its exercise, and that exercise is in the bank', (f) => {
    const art = ArtData.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
    expect(f).toBe(`${art.exerciseId}.json`);
    expect(BANK.some((e) => e.id === art.exerciseId)).toBe(true);
  });
});
