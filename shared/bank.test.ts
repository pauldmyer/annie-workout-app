import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { BANK, CARD_BANK } from './bank';
import { compile, total } from './compile';
import { CATEGORIES, Exercise } from './schema';
import { CIRCUITS } from './templates';

// Annie's bank = exactly the 121 exercises in her spreadsheet + Kettlebell High Pull (card only)
// + Paul's 3 warm-up moves (Dec 8 2026). Moves from outside the sheet say so in `source` and carry a flag.
// The "By Category" counts from her sheet are pinned here (the sheet itself is git-ignored).
const BY_CATEGORY = { Squat: 8, Lunge: 8, Hinge: 6, Glutes: 7, Chest: 7, Shoulders: 7, Back: 12, Biceps: 9, Triceps: 11, Combo: 10, Core: 31, Cardio: 5 };
/** How a spreadsheet move's `source` names it (alone, or after the cards it's also on). */
const SPREADSHEET = "Annie's Exercise Library (spreadsheet)";
const SHEET = fileURLToPath(new URL('../private/source/Annie Exercise Library_1.xlsx', import.meta.url));

/**
 * A move Annie made in the app (`custom`), copied into the repo with its id from her backup so its
 * picture and voice clip attach to it (`npm run bank:add`). Her own words: no flag, not a sheet row.
 */
const fromApp = (e: { custom?: boolean }) => !!e.custom;

describe("Annie's bank", () => {
  test('121 from the spreadsheet + Kettlebell High Pull + 3 warm-up moves (Paul, Dec 8 2026) + 9 Friday card moves (Dec 11 2026), in her categories; plus any Annie added in the app', () => {
    expect(BANK.filter((e) => !fromApp(e))).toHaveLength(136);
    const fromSheet = BANK.filter((e) => !e.flag && !fromApp(e));
    expect(fromSheet).toHaveLength(121);
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, fromSheet.filter((e) => e.category === c).length]));
    expect(counts).toEqual(BY_CATEGORY);
    expect(BANK.filter((e) => e.flag).map((e) => [e.id, e.flag])).toEqual([
      ['kettlebell-high-pull', 'On a card, not in the spreadsheet'],
      ['walk-outs', 'Warm-up: Annie to check the cue'],
      ['front-lunge-twist', 'Warm-up: Annie to check the cue'],
      ['cross-body-toe-touch', 'Warm-up: Annie to check the cue'],
      ['trx-tricep-extension', "Friday card: Claude's best guess, Annie to check"],
      ['quad-raises-on-bench', "Friday card: Claude's best guess, Annie to check"],
      ['chest-press-on-bench', "Friday card: Claude's best guess, Annie to check"],
      ['med-ball-slams', "Friday card: Claude's best guess, Annie to check"],
      ['bike', "Friday card: Claude's best guess, Annie to check"],
      ['run', "Friday card: Claude's best guess, Annie to check"],
      ['squat-3-pulse', "Friday card: Claude's best guess, Annie to check"],
      ['curtsy-to-3-tri-kickbacks', "Friday card: Claude's best guess, Annie to check"],
      ['balance-squats', "Friday card: Claude's best guess, Annie to check"],
      ['battle-rope', "Friday card: Claude's best guess, Annie to check"],
      ['jump-rope', "Friday card: Claude's best guess, Annie to check"],
    ]);
  });

  test.skipIf(!existsSync(SHEET))('names match the spreadsheet exactly (runs where the private file exists)', async () => {
    const { readSheet } = await import('../scripts/import-bank');
    const { rows } = await readSheet(SHEET);
    const sheetNames = rows.map((r) => r.exercise);
    // Every move whose source is the spreadsheet: exactly the sheet's rows, both ways, names as written.
    const fromSheet = BANK.filter((e) => e.source.includes(SPREADSHEET));
    expect(fromSheet.map((e) => e.name).sort()).toEqual([...sheetNames].sort());
    // Moves added outside it (Kettlebell High Pull from a card, Paul's Dec 8 warm-up moves) say where
    // they came from, carry a flag for Annie, and aren't a spreadsheet row under another source.
    for (const e of BANK.filter((x) => !x.source.includes(SPREADSHEET) && !fromApp(x))) {
      expect(e.source, e.id).toBeTruthy();
      expect(e.flag, e.id).toBeTruthy();
      expect(sheetNames, e.id).not.toContain(e.name);
    }
  });

  test("Annie's own app moves keep the app's source line, carry no flag, and nothing only the app sets", () => {
    for (const e of BANK.filter(fromApp)) {
      expect(e.source, e.id).toMatch(/ by Annie in the app$/);
      for (const k of ['flag', 'favorite', 'video', 'artReview', 'showArt', 'oneOff'] as const) expect(e[k], `${e.id} ${k}`).toBeFalsy();
    }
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
