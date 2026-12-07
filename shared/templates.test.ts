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
  test('4x2 = 3015 s (50:15)', () => {
    expect(secs(filled(blankFrom('4x2')))).toBe(3015);
    expect(fmt(3015)).toBe('50:15');
  });
  test('3x3 = 3075 s (51:15)', () => {
    expect(secs(filled(blankFrom('3x3')))).toBe(3075);
    expect(fmt(3075)).toBe('51:15');
  });
  test('Friday Circuit = 2790 s (46:30) before the closing, 3210 s (53:30) with it', () => {
    const w = filled(blankFrom('friday'));
    expect(secs(w)).toBe(3210);
    expect(secs({ ...w, closing: null })).toBe(2790);
  });
  test('Blank starts empty with one set at 45/15', () => {
    const w = blankFrom('blank');
    expect(w.sections).toHaveLength(1);
    expect([w.work, w.rest]).toEqual([45, 15]);
    expect(compile(w, byId)).toEqual([]);
  });
});

describe('template shapes', () => {
  test('4x2 and 3x3: between-set block after sets 1–3, then straight into plank and 14 stretches', () => {
    for (const id of ['4x2', '3x3'] as const) {
      const steps = compile(filled(blankFrom(id)), byId);
      const names = steps.map((s) => s.name);
      expect(names.filter((n) => n === 'Cardio')).toHaveLength(3);
      expect(names.filter((n) => n === 'Break')).toHaveLength(3);
      const plank = names.indexOf('Plank');
      expect(steps[plank - 1]!.kind).toBe('work'); // the last core move, no rest before the plank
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
    expect(secs(w)).toBe(3015);
  });
  test('3x3 example: card as printed, 3 core moves like the template', () => {
    const w = exampleFrom('3x3')!;
    expect(w.sections.at(-1)!.moves).toHaveLength(3);
    expect(w.sections.at(-1)!.slots).toBe(3);
    expect(w.sections.at(-1)!.unconfirmed).toBeUndefined();
    expect(secs(w)).toBe(3075);
  });
  test('no invented examples for the Friday Circuit or Blank', () => {
    expect(exampleFrom('friday')).toBeNull();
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
