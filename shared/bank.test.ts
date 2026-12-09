import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { BANK, CARD_BANK } from './bank';
import { compile, total } from './compile';
import { CATEGORIES, Exercise } from './schema';
import { CIRCUITS } from './templates';

// Annie's bank = exactly the 121 exercises in her spreadsheet + Kettlebell High Pull (card only).
// The "By Category" counts from her sheet are pinned here (the sheet itself is git-ignored).
const BY_CATEGORY = { Squat: 8, Lunge: 8, Hinge: 6, Glutes: 7, Chest: 7, Shoulders: 7, Back: 12, Biceps: 9, Triceps: 11, Combo: 10, Core: 31, Cardio: 5 };
const SHEET = fileURLToPath(new URL('../private/source/Annie Exercise Library_1.xlsx', import.meta.url));

describe("Annie's bank", () => {
  test('121 from the spreadsheet + Kettlebell High Pull + 3 warm-up moves (Paul, Dec 8 2026), in her categories', () => {
    expect(BANK).toHaveLength(125);
    const fromSheet = BANK.filter((e) => !e.flag);
    expect(fromSheet).toHaveLength(121);
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, fromSheet.filter((e) => e.category === c).length]));
    expect(counts).toEqual(BY_CATEGORY);
    expect(BANK.filter((e) => e.flag).map((e) => [e.id, e.flag])).toEqual([
      ['kettlebell-high-pull', 'On a card, not in the spreadsheet'],
      ['walk-outs', 'Warm-up: Annie to check the cue'],
      ['front-lunge-twist', 'Warm-up: Annie to check the cue'],
      ['cross-body-toe-touch', 'Warm-up: Annie to check the cue'],
    ]);
  });

  test.skipIf(!existsSync(SHEET))('names match the spreadsheet exactly (runs where the private file exists)', async () => {
    const { readSheet } = await import('../scripts/import-bank');
    const { rows } = await readSheet(SHEET);
    expect(BANK.map((e) => e.name).sort()).toEqual([...rows.map((r) => r.exercise), 'Kettlebell High Pull'].sort());
  });

  test('every entry is valid, ids are unique, each has a category and a spoken name', () => {
    for (const e of BANK) {
      expect(Exercise.safeParse(e).success, e.id).toBe(true);
      expect(e.category, e.id).toBeDefined();
      expect(e.spoken, e.id).toBeTruthy();
    }
    expect(new Set(BANK.map((e) => e.id)).size).toBe(BANK.length);
  });

  test('every card exercise kept its id (past workouts, templates and pictures keep working)', () => {
    const ids = new Set(BANK.map((e) => e.id));
    for (const c of CARD_BANK) expect(ids.has(c.id), c.id).toBe(true);
    // Renamed ones keep the card name as an alias.
    expect(BANK.find((e) => e.id === 'overhead-tricep-extensions')).toMatchObject({ name: 'Overhead Triceps Extension', aliases: expect.arrayContaining(['Overhead Tricep Extensions']) });
  });

  test('no equipment the sheet does not list (no inferred Mat or Wall)', () => {
    for (const e of BANK.filter((x) => !x.flag)) expect(e.equipment.filter((q) => q === 'Mat' || q === 'Wall'), e.name).toEqual([]);
  });

  test('the five card workouts run exactly as long as before the import', () => {
    const byId = new Map(BANK.map((e) => [e.id, e]));
    const before = { c01: 2310, c02: 2310, lbtg: 2310, ubsl: 2310, ubbq: 2370 };
    for (const c of CIRCUITS) {
      const w = c.build();
      for (const s of w.sections) for (const m of s.moves) expect(byId.has(m.exerciseId), m.exerciseId).toBe(true);
      expect(total(compile(w, byId)), c.key).toBe(before[c.key as keyof typeof before]);
    }
  });
});
