import { describe, expect, test } from 'vitest';
import { BANK } from './bank';
import { snapshotOf } from './compile';
import * as S from './schema';
import { blankWorkout, CIRCUITS, formatA, formatB } from './templates';

const byId = new Map(BANK.map((e) => [e.id, e]));

describe('schemas accept everything the app itself produces', () => {
  test("every move in Annie's bank", () => {
    for (const e of BANK) expect(S.Exercise.safeParse(e).success, e.id).toBe(true);
  });
  test('every template and its compiled snapshot', () => {
    for (const w of [...CIRCUITS.map((c) => c.build()), formatA(), formatB(), blankWorkout()]) {
      expect(S.Workout.parse(w)).toEqual(w);
      expect(S.Snapshot.safeParse(snapshotOf(w, byId)).success, w.title).toBe(true);
    }
  });
});

describe('schemas reject junk', () => {
  test('demo links must be https', () => {
    const e = { ...BANK[0]!, demoUrl: 'http://example.com/video' };
    expect(S.Exercise.safeParse(e).success).toBe(false);
    expect(S.Exercise.safeParse({ ...e, demoUrl: 'https://example.com/video' }).success).toBe(true);
    expect(S.Exercise.safeParse({ ...e, demoUrl: 'javascript:alert(1)' }).success).toBe(false);
  });
  test('ids, intervals and audiences are bounded', () => {
    const w = CIRCUITS[0]!.build();
    expect(S.Workout.safeParse({ ...w, id: '../etc' }).success).toBe(false);
    expect(S.Workout.safeParse({ ...w, work: -5 }).success).toBe(false);
    expect(S.Workout.safeParse({ ...w, work: 99999 }).success).toBe(false);
    expect(S.Audience.safeParse({ type: 'person' }).success).toBe(false);
    expect(S.Audience.safeParse({ type: 'everyone' }).success).toBe(false);
  });
});
