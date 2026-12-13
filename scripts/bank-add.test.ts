import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { applyImport, BANK, CARD_BANK, ImportedBank } from '../shared/bank';
import type { Exercise } from '../shared/types';
import { addToBankFile, newAppMoves, pick, repoCopy } from './bank-add-lib';

// Fictional moves, shaped like a backup's (Studio → Download a backup). Never Annie's real data.
const mine: Exercise = {
  id: 'ex_ab12cd34', name: 'Skater Hops', aliases: [], groups: ['Legs'], focus: 'Legs', equipment: ['Bodyweight'], category: 'Cardio',
  cue: 'Leap side to side, land soft.', source: 'Added by Annie in the app', custom: true, favorite: true, showArt: false,
  video: { url: 'https://example.com/v.mp4', contentType: 'video/mp4', sizeBytes: 10, uploadedAt: '2026-12-01T10:00:00.000Z' },
  artReview: { status: 'mine', at: '2026-12-01T10:00:00.000Z', v: 'v1' },
} as Exercise;
const oneOff: Exercise = { ...mine, id: 'ex_oneoff01', name: 'Just Today', oneOff: true };
const BANK_FILE = readFileSync(fileURLToPath(new URL('../shared/bank-imported.json', import.meta.url)), 'utf8');

describe('bank:add (copy a move Annie made in the app into the repo)', () => {
  test('lists only her saved app moves the repo lacks', () => {
    expect(newAppMoves([mine, oneOff, BANK[0]!, { ...BANK[1]!, custom: true }])).toEqual([mine]);
  });

  test('finds a move by id or exact name (case and dashes ignored), never a near miss', () => {
    expect(pick([mine], ['ex_ab12cd34']).found).toEqual([mine]);
    expect(pick([mine], ['skater  hops']).found).toEqual([mine]);
    expect(pick([mine], ['Skater Hop'])).toEqual({ found: [], missing: ['Skater Hop'] });
  });

  test('copies her words exactly, without what only the app keeps', () => {
    const copy = repoCopy(mine);
    for (const k of ['favorite', 'video', 'artReview', 'showArt', 'oneOff'] as const) expect(copy[k]).toBeUndefined();
    expect(copy).toMatchObject({ id: 'ex_ab12cd34', name: 'Skater Hops', cue: 'Leap side to side, land soft.', source: 'Added by Annie in the app', custom: true });
  });

  test('adds it to the shipped bank once, and keeps everything already there', () => {
    const once = addToBankFile(BANK_FILE, [mine]);
    expect(addToBankFile(once, [mine])).toBe(once);
    const bank = applyImport(CARD_BANK, ImportedBank.parse(JSON.parse(once)));
    expect(bank.map((e) => e.id)).toEqual([...BANK.map((e) => e.id), 'ex_ab12cd34']);
    expect(bank.at(-1)).toEqual(repoCopy(mine));
  });
});
