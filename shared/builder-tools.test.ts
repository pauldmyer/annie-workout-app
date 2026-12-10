import { describe, expect, test } from 'vitest';
import { cantDuplicate, copySection, draftFrom, duplicateSet, recentMoves, templateFrom, templateOutline, templateSeconds, undoDuplicate } from './builder-tools';
import { compile, total } from './compile';
import { BANK } from './bank';
import { MAX_SETS, MyTemplate, Workout } from './schema';
import { blankFrom, CIRCUITS, exampleFrom, newSection, templateSeconds as builtInSeconds } from './templates';
import type { Workout as WorkoutT } from './types';

const byId = new Map(BANK.map((e) => [e.id, e]));
const card = () => exampleFrom('4x2')!;
/** Every id in a workout: sets, moves, blocks and block items. */
const ids = (w: Pick<WorkoutT, 'warmup' | 'sections' | 'closing'>) => [
  ...[w.warmup, w.closing, ...w.sections.flatMap((s) => [s.after, s.betweenRounds])].flatMap((b) => (b ? [b.id, ...b.items.map((i) => i.id)] : [])),
  ...w.sections.flatMap((s) => [s.id, ...s.moves.map((m) => m.id)]),
];

describe('recent moves', () => {
  const w = (id: string, at: string, moves: string[][]): WorkoutT => ({ ...blankFrom('blank'), id, updatedAt: at, sections: moves.map((m, i) => ({ ...newSection(i), moves: m.map((exerciseId, k) => ({ id: `${id}${i}${k}`, exerciseId })) })) });
  const sent = (at: string, moves: string[]) => ({ publishedAt: at, snapshot: { sections: [{ moves: moves.map((exerciseId) => ({ exerciseId })) }] } });
  const all = () => true;

  test('newest first, drafts and sent together, each move once', () => {
    const list = recentMoves(
      [w('a', '2026-12-01T10:00:00Z', [['curl', 'deadlift']]), w('b', '2026-12-03T10:00:00Z', [['push-up'], ['curl']])],
      [sent('2026-12-02T10:00:00Z', ['goblet-squat', 'deadlift'])],
      all,
    );
    expect(list).toEqual(['push-up', 'curl', 'goblet-squat', 'deadlift']);
  });

  test('about 12, skips what it shouldn’t show, and leaves out the workout being built', () => {
    const many = BANK.slice(0, 30).map((e) => e.id);
    const list = recentMoves([w('now', '2026-12-09T00:00:00Z', [[many[29]!]]), w('old', '2026-12-01T00:00:00Z', [many])], [], (id) => id !== many[6], { exclude: 'now' });
    expect(list).toHaveLength(12);
    expect(list[0]).toBe(many[0]); // the draft being built doesn't count
    expect(list).not.toContain(many[29]);
    expect(list).not.toContain(many[6]);
  });

  test('only the sets’ moves: the warm-up and stretches are the same every time', () => {
    const d = blankFrom('4x2');
    expect(d.warmup?.items.some((i) => i.exerciseId)).toBe(true);
    expect(recentMoves([d], [], all)).toEqual([]);
  });
});

describe('Save as my template', () => {
  test('keeps the structure (sets, moves, times, warm-up, stretches), not the draft', () => {
    const w = { ...card(), title: 'Back day', publishedVersion: 3, revision: 7 };
    w.sections[0]!.work = 50;
    w.sections[0]!.moves[1]!.rest = 20;
    const t = templateFrom(w, '  Back day  ', new Date('2026-12-10T12:00:00Z'));
    expect(MyTemplate.parse(t)).toEqual(t);
    expect(t.name).toBe('Back day');
    expect(t.createdAt).toBe('2026-12-10T12:00:00.000Z');
    expect(Object.keys(t.workout).sort()).toEqual(['closing', 'focus', 'kicker', 'rest', 'sections', 'template', 'warmup', 'work']);
    expect(t.workout.sections.map((s) => s.moves.map((m) => m.exerciseId))).toEqual(w.sections.map((s) => s.moves.map((m) => m.exerciseId)));
    expect(t.workout.sections[0]!.work).toBe(50);
    expect(t.workout.sections[0]!.moves[1]!.rest).toBe(20);
    expect(t.workout.warmup?.items.map((i) => i.name)).toEqual(w.warmup?.items.map((i) => i.name));
    expect(t.workout.closing?.items.map((i) => i.name)).toEqual(w.closing?.items.map((i) => i.name));
  });

  test('a draft from it runs exactly as long, with all new ids, and nothing shared', () => {
    const w = card();
    const t = templateFrom(w, 'Back day');
    const d = draftFrom(t);
    expect(Workout.parse(d)).toEqual(d);
    expect(total(compile(d, byId))).toBe(total(compile(w, byId)));
    expect(d.title).toBe('Back day');
    expect(d.origin).toBe('Started from your template “Back day”');
    expect([d.revision, d.publishedVersion, d.dirty]).toEqual([0, 0, true]);
    const fresh = ids(d);
    expect(new Set(fresh).size).toBe(fresh.length);
    for (const id of fresh) expect(ids(w).concat(ids(t.workout))).not.toContain(id);
    // Changing the template afterwards (it's copied, not linked) leaves the draft alone.
    t.workout.sections[0]!.moves.length = 0;
    t.workout.warmup!.items.length = 0;
    expect(d.sections[0]!.moves).toHaveLength(4);
    expect(d.warmup!.items.length).toBeGreaterThan(0);
  });

  test('a second draft from the same template is a second copy', () => {
    const t = templateFrom(card(), 'Back day');
    const [a, b] = [draftFrom(t), draftFrom(t)];
    expect(a.id).not.toBe(b.id);
    expect(ids(a).filter((x) => ids(b).includes(x))).toEqual([]);
  });

  test('its time on Build: as it runs, or as if its sets were filled (like the built-in tiles)', () => {
    const w = card();
    expect(templateSeconds(templateFrom(w, 'x'), byId)).toBe(total(compile(w, byId)));
    expect(templateSeconds(templateFrom(blankFrom('3x3'), 'x'), byId)).toBe(builtInSeconds('3x3'));
    expect(templateSeconds(templateFrom(blankFrom('friday'), 'x'), byId)).toBe(builtInSeconds('friday'));
    expect(templateSeconds(templateFrom({ ...blankFrom('blank'), warmup: null, closing: null }, 'x'), byId)).toBe(0);
  });

  test('a station circuit and an empty set both save', () => {
    const f = templateFrom(blankFrom('friday'), 'My Friday');
    expect(templateOutline(f)).toBe('13 stations · 3 rounds');
    expect(templateOutline(templateFrom(card(), 'x'))).toBe('4 sets · 16 moves');
    expect(templateOutline(templateFrom(blankFrom('blank'), 'x'))).toBe('1 set · 0 moves');
  });
});

describe('Duplicate set', () => {
  test('a copy with new ids right after the original, the numbers kept in order', () => {
    const w = card();
    const before = w.sections.map((s) => s.id);
    const id = duplicateSet(w, 1)!;
    expect(w.sections.map((s) => s.name)).toEqual(['Set 1', 'Set 2', 'Set 3', 'Set 4', 'Set 5']);
    expect(w.sections[2]!.id).toBe(id);
    expect(w.sections[2]!.moves.map((m) => m.exerciseId)).toEqual(w.sections[1]!.moves.map((m) => m.exerciseId));
    expect(w.sections[2]!.label).toBe(w.sections[1]!.label);
    const all = ids(w);
    expect(new Set(all).size).toBe(all.length);
    expect(Workout.parse(w)).toBeTruthy();
    undoDuplicate(w, id);
    expect(w.sections.map((s) => s.id)).toEqual(before);
    expect(w.sections.map((s) => s.name)).toEqual(['Set 1', 'Set 2', 'Set 3', 'Set 4']);
  });

  test('adds exactly the set’s time plus what runs between sets', () => {
    const w = card();
    const t0 = total(compile(w, byId));
    const set2 = total(compile({ ...w, warmup: null, closing: null, sections: [w.sections[1]!] }, byId));
    const between = w.sections[1]!.after!.items.reduce((n, i) => n + i.seconds, 0);
    duplicateSet(w, 1);
    expect(total(compile(w, byId))).toBe(t0 + set2 + between);
  });

  test('duplicating the last set keeps the usual block between them', () => {
    const w = card();
    duplicateSet(w, 3);
    expect(w.sections[3]!.after?.name).toBe(w.sections[2]!.after?.name);
    expect(w.sections[3]!.after?.id).not.toBe(w.sections[2]!.after?.id);
    expect(w.sections[4]!.after).toBeNull();
  });

  test('a set she named herself gets “(copy)”, and the others keep their names', () => {
    const w = card();
    w.sections[0]!.name = 'Legs';
    duplicateSet(w, 0);
    expect(w.sections.map((s) => s.name)).toEqual(['Legs', 'Legs (copy)', 'Set 2', 'Set 3', 'Set 4']);
  });

  test('the limits: at most MAX_SETS sets, and one station circuit', () => {
    const w = card();
    while (w.sections.length < MAX_SETS) w.sections.push(copySection(w.sections[0]!));
    expect(cantDuplicate(w, 0)).toMatch(/up to 30 sets/);
    expect(duplicateSet(w, 0)).toBeNull();
    expect(w.sections).toHaveLength(MAX_SETS);
    const f = blankFrom('friday');
    expect(cantDuplicate(f, 0)).toMatch(/one circuit of stations/);
    expect(duplicateSet(f, 0)).toBeNull();
    expect(cantDuplicate(CIRCUITS[0]!.build(), 0)).toBeNull();
  });
});
