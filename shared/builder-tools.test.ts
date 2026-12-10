import { describe, expect, test } from 'vitest';
import { draftFrom, recentMoves, templateFrom, templateOutline, templateSeconds } from './builder-tools';
import { compile, total } from './compile';
import { BANK } from './bank';
import { MyTemplate, Workout } from './schema';
import { blankFrom, exampleFrom, newSection, templateSeconds as builtInSeconds } from './templates';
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
