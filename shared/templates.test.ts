import { describe, expect, test } from 'vitest';
import { BANK } from './bank';
import { compile, fmt, total } from './compile';
import * as S from './schema';
import { BETWEEN_SETS, FRIDAY_CIRCUIT, STRETCHES } from './template-defaults';
import { blankFrom, CIRCUITS, exampleFrom, TEMPLATE_IDS } from './templates';
import type { Workout } from './types';

// The template totals, pinned. If a value in template-defaults.ts changes on purpose
// (Paul's answers), update the expected totals here in the same change.
// Dec 6 2026, Paul's doc: between sets 3:45 (run 1:00, break 1:45), 3x3 core 3 moves,
// Friday break 1:30.
// Dec 8 2026, Paul: a warm-up (8 moves × 0:20, then a 1:00 break = 3:40) opens the 4x2, 3x3 and
// Blank. Dec 11 2026, Paul: the Friday Circuit starts with the warm-up too (Settings can turn it off).
// Blank ends with the stretches.
// Dec 31 2026, Luke: a 0:15 rest before the plank in the 4x2 and 3x3.

const byId = new Map(BANK.map((e) => [e.id, e]));
/** Fill every set with as many bank moves as the template builds it for. */
function filled(w: Workout): Workout {
  let n = 0;
  for (const s of w.sections) s.moves = Array.from({ length: s.slots ?? 0 }, () => ({ id: `m${n}`, exerciseId: BANK[n++ % BANK.length]!.id }));
  return w;
}
const secs = (w: Workout) => total(compile(w, byId));

describe('template totals', () => {
  test('between sets = 225 s (3:45): Rest 0:15 · Cardio 0:30 · Rest 0:15 · Run or Farmer Carry 1:00 · Break 1:45', () => {
    expect(BETWEEN_SETS.items.map((i) => `${i.name} ${i.seconds}`)).toEqual(['Rest 15', 'Cardio 30', 'Rest 15', 'Run or Farmer Carry 60', 'Break 105']);
    expect(BETWEEN_SETS.items.reduce((t, i) => t + i.seconds, 0)).toBe(225);
  });
  test('warm-up = 220 s (3:40): 8 moves × 0:20, then Break 1:00', () => {
    const w = blankFrom('4x2').warmup!;
    expect(w.items.map((i) => `${i.name} ${i.seconds}`)).toEqual([
      'High Knees 20', 'Bodyweight Squat 20', 'Bird Dog 20', 'Walk-Outs 20', 'Jumping Jacks 20', 'Front Lunge Twist 20', 'Cross Body Toe Touch 20', 'Squat Jumps 20', 'Break 60',
    ]);
    expect(w.items.every((i) => i.kind === 'rest' || i.exerciseId)).toBe(true); // each move is a bank exercise: its picture and its name
  });
  test('4x2 = 3250 s (54:10): 3030 + the warm-up', () => {
    expect(secs(filled(blankFrom('4x2')))).toBe(3250);
    expect(fmt(3250)).toBe('54:10');
    expect(secs(filled(blankFrom('4x2', { warmup: null })))).toBe(3030);
  });
  test('3x3 = 3310 s (55:10): 3090 + the warm-up', () => {
    expect(secs(filled(blankFrom('3x3')))).toBe(3310);
    expect(fmt(3310)).toBe('55:10');
    expect(secs(filled(blankFrom('3x3', { warmup: null })))).toBe(3090);
  });
  test('Friday Circuit = 3010 s (50:10) with the warm-up before the closing, 3430 s (57:10) with it; without the warm-up 3210 s (53:30)', () => {
    const w = filled(blankFrom('friday'));
    expect(w.warmup?.items).toHaveLength(9); // the warm-up opens it (Paul, Dec 11 2026)
    expect(secs(w)).toBe(3430);
    expect(fmt(3430)).toBe('57:10');
    expect(secs({ ...w, closing: null })).toBe(3010);
    expect(secs({ ...w, warmup: null })).toBe(3210); // Settings → "Friday Circuits too" off, or None in the builder
    expect(blankFrom('friday', { warmupOnFriday: false }).warmup).toBeNull();
  });
  test('Blank starts empty with one set at 45/15', () => {
    const w = blankFrom('blank');
    expect(w.sections).toHaveLength(1);
    expect(w.warmup?.items).toHaveLength(9);
    expect(w.closing?.items.filter((i) => i.kind === 'work')).toHaveLength(14);
    expect([w.work, w.rest]).toEqual([45, 15]);
    expect(compile(w, byId)).toEqual([]);
  });
});

describe('template shapes', () => {
  test('4x2 and 3x3: between-set block after sets 1–3, then Rest 0:15, plank and 14 stretches', () => {
    for (const id of ['4x2', '3x3'] as const) {
      const steps = compile(filled(blankFrom(id)), byId);
      const names = steps.map((s) => s.name);
      expect(names.filter((n) => n === 'Cardio')).toHaveLength(3);
      expect(steps.filter((s) => s.name === 'Break' && s.block === 'Between sets')).toHaveLength(3);
      const plank = names.indexOf('Plank');
      expect(steps[plank - 1]).toMatchObject({ kind: 'rest', name: 'Rest', seconds: 15, block: 'Plank & stretch' }); // Luke, Dec 31 2026
      expect(steps[plank - 2]).toMatchObject({ kind: 'work', section: 3 }); // the last core move
      expect(names.slice(plank + 1)).toEqual([
        'Child’s Pose', 'Cat Cow', 'Straight Leg Up', 'Leg Crossover', 'Figure 4', 'Straight Leg Up', 'Leg Crossover', 'Figure 4',
        'Runner Lunge', 'Pull Back', 'Runner Lunge', 'Pull Back', 'Standing Quad Stretch', 'Standing Quad Stretch',
      ]);
      expect(steps.slice(plank + 1).every((s) => s.seconds === 30 && s.kind === 'work')).toBe(true);
      // Confirmed by Paul: the between-set block carries no "Unconfirmed" label.
      expect(blankFrom(id).sections[0]!.after?.unconfirmed).toBeUndefined();
      // A between-set block replaces the set's last rest: Rest 0:15 opens it.
      const cardio = names.indexOf('Cardio');
      expect(steps[cardio - 2]!.kind).toBe('work');
      expect(steps[cardio - 1]).toMatchObject({ kind: 'rest', seconds: 15, block: 'Between sets' });
    }
  });

  test('Friday Circuit: stations in the same order each round, per-round timing, run & break between rounds', () => {
    const w = filled(blankFrom('friday'));
    const steps = compile(w, byId);
    const work = steps.filter((s) => s.kind === 'work' && !s.block);
    expect(work).toHaveLength(39);
    const order = (r: number) => work.filter((s) => s.round === r).map((s) => s.exerciseId);
    expect(order(2)).toEqual(order(1));
    expect(order(3)).toEqual(order(1));
    expect(work.filter((s) => s.round === 1).every((s) => s.seconds === 60)).toBe(true);
    expect(work.filter((s) => s.round === 3).every((s) => s.seconds === 30 && s.roundLabel === 'Lightning round')).toBe(true);
    expect(steps.filter((s) => s.name === 'Switch' && s.round === 1).map((s) => s.seconds)).toEqual(Array(12).fill(15));
    expect(steps.filter((s) => s.name === 'Switch' && s.round === 3).map((s) => s.seconds)).toEqual(Array(12).fill(10));
    expect(steps.filter((s) => s.block === 'Between rounds').map((s) => `${s.name} ${s.seconds} r${s.round}`))
      .toEqual(['Run 90 r1', 'Break 90 r1', 'Run 90 r2', 'Break 90 r2']);
    // Labels: "Round 2 of 3 · Station 5 of 13".
    expect(work[13 + 4]).toMatchObject({ round: 2, rounds: 3, station: 5, stations: 13 });
    // The lightning round runs straight into the stretches (no run, no rest).
    const firstStretch = steps.findIndex((s) => s.name === STRETCHES.names[0]);
    expect(steps[firstStretch - 1]).toMatchObject({ round: 3, station: 13 });
    expect(steps.some((s) => s.name === 'Plank')).toBe(FRIDAY_CIRCUIT.closingPlank);
  });

  test('timing precedence: move → round → section → workout', () => {
    const w = filled(blankFrom('friday'));
    const c = w.sections[0]!;
    c.work = 50; // the section default loses to per-round timing
    c.moves[0]!.work = 75; // a move override wins everywhere
    const work = compile(w, byId).filter((s) => s.kind === 'work' && !s.block);
    expect(work.filter((s) => s.station === 1).map((s) => s.seconds)).toEqual([75, 75, 75]);
    expect(work.filter((s) => s.station === 2).map((s) => s.seconds)).toEqual([60, 60, 30]);
    delete c.roundTiming;
    const plain = compile(w, byId).filter((s) => s.kind === 'work' && !s.block);
    expect(plain.filter((s) => s.station === 2).map((s) => s.seconds)).toEqual([50, 50, 50]);
  });

  test('between-rounds blocks only apply to circuits', () => {
    const w = filled(blankFrom('friday'));
    w.sections[0]!.kind = 'straight';
    expect(compile(w, byId).some((s) => s.block === 'Between rounds')).toBe(false);
  });
});

describe('examples from Annie’s cards', () => {
  test('4x2 example: card #01’s sets with the 4x2 blocks, noted', () => {
    const w = exampleFrom('4x2')!;
    expect(w.title).toBe('Back, Biceps & Legs');
    expect(w.origin).toMatch(/2:30 rest between sets/);
    expect(secs(w)).toBe(3250);
  });
  test('3x3 example: card as printed, 3 core moves like the template', () => {
    const w = exampleFrom('3x3')!;
    expect(w.sections.at(-1)!.moves).toHaveLength(3);
    expect(w.sections.at(-1)!.slots).toBe(3);
    expect(w.sections.at(-1)!.unconfirmed).toBeUndefined();
    expect(secs(w)).toBe(3310);
  });
  test('Friday example: the 13 station cards of Dec 11 2026, in order, with the template\'s timing', () => {
    const w = exampleFrom('friday')!;
    expect(w.title).toBe('Friday Circuit, Dec 11');
    expect(w.origin).toMatch(/^Example: the Friday Circuit of Dec 11 2026/);
    const ids = w.sections[0]!.moves.map((m) => m.exerciseId);
    expect(ids).toHaveLength(13);
    expect(ids[0]).toBe('trx-tricep-extension');
    expect(ids.at(-1)).toBe('battle-rope');
    // The card's "Bike or Run" and "Battle Rope or Jump Rope" are "or" moves.
    const ors = w.sections[0]!.moves.filter((m) => m.or).map((m) => [m.exerciseId, m.or]);
    expect(ors).toEqual([['bike', 'run'], ['battle-rope', 'jump-rope']]);
    expect(compile(w, byId).filter((s) => s.orExerciseId).map((s) => s.name).slice(0, 2)).toEqual(['Bike or Run', 'Battle Rope or Jump Rope']);
    for (const id of ids) expect(byId.has(id), id).toBe(true); // every station is in the bank
    expect(secs(w)).toBe(3430); // same as the filled template: 57:10 with the warm-up
  });
  test('no invented example for Blank', () => {
    expect(exampleFrom('blank')).toBeNull();
  });
  test('the cards themselves stay as printed (2:30 between sets, no closing)', () => {
    const c01 = CIRCUITS[0]!.build();
    expect(secs(c01)).toBe(38 * 60 + 30);
    expect(c01.closing).toBeNull();
  });
  test('every template and example passes the schema', () => {
    for (const id of TEMPLATE_IDS) {
      expect(S.Workout.safeParse(blankFrom(id)).success, id).toBe(true);
      const ex = exampleFrom(id);
      if (ex) expect(S.Workout.safeParse(ex).success, `${id} example`).toBe(true);
    }
  });
});
