import { describe, expect, test } from 'vitest';
import { BANK } from '../shared/bank';
import { buildDraft, LinkPayload } from '../shared/claude-link';
import { compile, total } from '../shared/compile';
import { draftFrom, templateFrom, templateSeconds } from '../shared/builder-tools';
import { blankFrom, exampleFrom } from '../shared/templates';
import type { Exercise, MyTemplate, Publication } from '../shared/types';
import { brief, findTemplate, starterFrom } from './design-lib';

// Fictional data only (demo-style), never Annie's real backup.
const byId = new Map(BANK.map((e) => [e.id, e]));
const example = exampleFrom('4x2')!;
const mine: MyTemplate = templateFrom({ ...example, title: 'Leg Day Favorite' }, 'Leg Day Favorite');
const noWarmup: MyTemplate = { ...mine, id: 'tpl_nowarm', name: 'No Warm-up', workout: { ...mine.workout, warmup: undefined } };
const sent = (date: string, title: string): Publication => ({
  id: `pub_${date}`, workoutId: 'w1', idempotencyKey: date, version: 1, audience: { type: 'class' }, date, publishedAt: `${date}T08:00:00.000Z`, status: 'live',
  snapshot: { title, focus: ['Legs'], equipment: [], totalSeconds: 2310, sections: [] },
} as unknown as Publication);
const backup = {
  exercises: BANK.map((e): Exercise => (e.id === 'goblet-squat' ? { ...e, favorite: true } : e)),
  workouts: [example],
  templates: [mine, noWarmup],
  publications: [sent('2026-12-10', 'Last Week Legs'), sent('2026-12-16', 'Wednesday Back')],
  settings: { classes: [{ id: 'cls_a', name: '6:15 Crew', time: '06:15', memberIds: [] }], classSchedule: { days: [1, 3, 5], time: null }, classWorkouts: 'everyone' as const },
};

describe('design:brief (what a workout suggestion starts from)', () => {
  const out = brief(backup, { today: '2026-12-14' }).join('\n');
  test('lists her classes, the built-in templates and hers (with the same time as her tile), favorites, recent and sent', () => {
    expect(out).toContain('6:15 Crew · 06:15');
    expect(out).toContain('Class days: Mon, Wed, Fri');
    for (const t of ['4x2:', '3x3:', 'friday:', 'blank:']) expect(out).toContain(t);
    const mins = Math.floor(templateSeconds(mine, byId) / 60);
    expect(out).toMatch(new RegExp(`"Leg Day Favorite" \\(from 4x2\\) · ${mins}:`));
    expect(out).toMatch(/FAVORITES \(1\)\n {2}Goblet Squat/);
    expect(out).toMatch(/TODAY AND LATER\n {2}2026-12-16 · every class · "Wednesday Back"/);
    expect(out).toMatch(/SENT RECENTLY \(newest first\)\n {2}2026-12-10 · every class · "Last Week Legs"/);
    expect(out).toContain('Goblet Squat [goblet-squat] · ');
  });

  test('finds her template by exact name only (case and spaces ignored), never a near miss', () => {
    expect(findTemplate(backup, '  leg day   FAVORITE')?.id).toBe(mine.id);
    expect(findTemplate(backup, 'Leg Day')).toBeUndefined();
  });

  test('a starter from her template opens as the same workout her own copy makes (moves, sets, time)', () => {
    for (const t of [mine, noWarmup]) {
      const starter = LinkPayload.parse(starterFrom(t));
      if (starter.kind !== 'workout') throw new Error('not a workout');
      const { workout: built, notFound } = buildDraft(starter.workout, BANK);
      const own = draftFrom(t);
      expect(notFound).toEqual([]);
      expect(total(compile(built, byId))).toBe(total(compile(own, byId)));
      expect(built.sections.map((s) => s.moves.map((m) => m.exerciseId))).toEqual(own.sections.map((s) => s.moves.map((m) => m.exerciseId)));
      expect(!!built.warmup).toBe(!!own.warmup);
    }
  });

  test('a blank workout still makes a valid starter', () => {
    const t = templateFrom({ ...blankFrom('blank'), title: 'Empty' }, 'Empty');
    expect(LinkPayload.safeParse(starterFrom(t)).success).toBe(true);
  });
});
