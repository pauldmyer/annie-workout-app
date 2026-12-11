import { describe, expect, test } from 'vitest';
import { BANK } from '../../shared/bank';
import { compile, snapshotOf, total } from '../../shared/compile';
import { blankFrom } from '../../shared/templates';
import type { Workout } from '../../shared/types';
import { BOARD_STEP, boardSteps, fromStation, hasStations, personalStation, stationCount } from './stations';

const byId = new Map(BANK.map((e) => [e.id, e]));
function friday(): Workout {
  const w = blankFrom('friday');
  w.sections[0]!.moves = Array.from({ length: 13 }, (_, i) => ({ id: `m${i}`, exerciseId: BANK[i]!.id }));
  return w;
}
const snap = snapshotOf(friday(), byId);
const steps = compile(friday(), byId);
const stationWork = (s: ReturnType<typeof compile>) => s.filter((x) => x.kind === 'work' && x.station && !x.block);

describe('Friday Circuit stations', () => {
  test('a workout with stations is recognized; a 4x2 is not', () => {
    expect(hasStations(snap)).toBe(true);
    expect(stationCount(snap)).toBe(13);
    const w = blankFrom('4x2');
    w.sections.forEach((s, i) => (s.moves = [{ id: `a${i}`, exerciseId: BANK[0]!.id }, { id: `b${i}`, exerciseId: BANK[1]!.id }]));
    expect(hasStations(snapshotOf(w, byId))).toBe(false);
  });

  test('the next number at each switch, 13 → 1', () => {
    expect(personalStation(5, 1, 13)).toBe(5);
    expect(personalStation(5, 9, 13)).toBe(13);
    expect(personalStation(5, 10, 13)).toBe(1);
    expect(personalStation(13, 2, 13)).toBe(1);
  });

  test('starting at station 5: 5, 6 … 13, 1 … 4 every round (the lightning round too); same timing as everyone', () => {
    const mine = fromStation(steps, 5);
    expect(mine.map((s) => [s.kind, s.seconds])).toEqual(steps.map((s) => [s.kind, s.seconds])); // the shared clock
    expect(total(mine)).toBe(total(steps));
    const work = stationWork(mine);
    expect(work).toHaveLength(39);
    for (const round of [0, 1, 2]) {
      const r = work.slice(round * 13, round * 13 + 13);
      expect(r.map((s) => s.station)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4]);
      expect(r[0]!.exerciseId).toBe(BANK[4]!.id);
      expect(r[0]!.name).toBe(BANK[4]!.name);
      expect(r[9]!.exerciseId).toBe(BANK[0]!.id);
    }
    expect(work[26]!.roundLabel).toBe('Lightning round');
    // Blocks (the run, the break, the stretches) are the same for everyone.
    expect(mine.filter((s) => s.block)).toEqual(steps.filter((s) => s.block));
  });

  test('an "or" station keeps its second choice for whoever is at it (and the TV board names no move)', () => {
    const withOr = steps.map((s) => (s.kind === 'work' && s.station === 7 && !s.block ? { ...s, name: 'Bike or Run', exerciseId: 'bike', orExerciseId: 'run' } : s));
    const mine = stationWork(fromStation(withOr, 5)).filter((s) => s.station === 7);
    expect(mine.map((s) => [s.name, s.exerciseId, s.orExerciseId])).toEqual([0, 1, 2].map(() => ['Bike or Run', 'bike', 'run']));
    expect(stationWork(fromStation(withOr, 5)).filter((s) => s.station !== 7).every((s) => !s.orExerciseId)).toBe(true);
    expect(boardSteps(withOr).some((s) => s.orExerciseId)).toBe(false);
  });

  test('starting at station 1 is the workout as written', () => {
    expect(fromStation(steps, 1)).toEqual(steps);
  });

  test('the class TV: no move name on station steps (the voice says just "Start"), timing unchanged', () => {
    const board = boardSteps(steps);
    expect(board.map((s) => s.seconds)).toEqual(steps.map((s) => s.seconds));
    for (const s of stationWork(board)) {
      expect(s.name).toBe(BOARD_STEP);
      expect(s.exerciseId).toBeUndefined();
      expect(s.cue).toBe('');
    }
    expect(board.filter((s) => s.block)).toEqual(steps.filter((s) => s.block));
  });
});
