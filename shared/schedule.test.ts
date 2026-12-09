import { describe, expect, test } from 'vitest';
import { classTime, dayOrder, isClassDay, matchesFilter, monthAgenda, nextClass, weekAgenda, type Scheduled } from './schedule';

// Wed Dec 9 2026; its week runs Sun Dec 6 → Sat Dec 12.
const TODAY = '2026-12-09';
let n = 0;
const p = (date: string, audience: Scheduled['audience'] = { type: 'class' }, status: Scheduled['status'] = 'live'): Scheduled =>
  ({ id: `p${++n}`, date, audience, status, publishedAt: `2026-12-01T0${n % 10}:00:00Z` });
const maya = { type: 'person', clientId: 'c_maya' } as const;
const jordan = { type: 'person', clientId: 'c_jordan' } as const;

describe('week agenda', () => {
  test('Sunday → Saturday, past days marked, today marked, items on their day', () => {
    const a = p('2026-12-07'), b = p('2026-12-09', maya), c = p('2026-12-13');
    const w = weekAgenda([a, b, c], TODAY, TODAY, { kind: 'all' });
    expect(w.map((d) => d.date)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    expect(w.filter((d) => d.past).map((d) => d.date)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08']);
    expect(w.find((d) => d.today)!.date).toBe(TODAY);
    expect(w[1]!.items).toEqual([a]);
    expect(w[3]!.items).toEqual([b]);
    expect(w.flatMap((d) => d.items)).not.toContain(c); // next week
  });

  test('a day lists live before unpublished, class before personal', () => {
    const x = p(TODAY, maya), y = p(TODAY, { type: 'class' }, 'unpublished'), z = p(TODAY);
    expect([x, y, z].sort(dayOrder)).toEqual([z, x, y]);
  });

  test('filters: all, class, one client', () => {
    const cls = p(TODAY), m = p(TODAY, maya), j = p(TODAY, jordan);
    expect(matchesFilter(cls, { kind: 'class' })).toBe(true);
    expect(matchesFilter(m, { kind: 'class' })).toBe(false);
    // One class: sent to it, or to every class (no classIds); not another class's.
    const six = p(TODAY, { type: 'class', classIds: ['k6'] }), seven = p(TODAY, { type: 'class', classIds: ['k7'] });
    expect([six, seven, cls, m].map((x) => matchesFilter(x, { kind: 'class', classId: 'k6' }))).toEqual([true, false, true, false]);
    const day = (f: Parameters<typeof weekAgenda>[3]) => weekAgenda([cls, m, j], TODAY, TODAY, f).find((d) => d.today)!.items;
    expect(day({ kind: 'all' })).toHaveLength(3);
    expect(day({ kind: 'class' })).toEqual([cls]);
    expect(day({ kind: 'client', clientId: 'c_maya' })).toEqual([m]);
  });
});

describe('month agenda', () => {
  test('whole weeks covering the month, each day with its items', () => {
    const a = p('2026-12-01'), b = p('2026-12-31', maya), outside = p('2027-01-02');
    const m = monthAgenda([a, b, outside], TODAY, TODAY, { kind: 'all' });
    expect(m).toHaveLength(5); // Nov 29 – Jan 2
    expect(m[0]![0]!.date).toBe('2026-11-29');
    expect(m.flat().find((d) => d.date === '2026-12-01')!.items).toEqual([a]);
    expect(m.flat().find((d) => d.date === '2027-01-02')!.items).toEqual([outside]); // shown in the edge week
    expect(monthAgenda([a, b], TODAY, TODAY, { kind: 'client', clientId: 'c_maya' }).flat().flatMap((d) => d.items)).toEqual([b]);
  });
});

describe('class days', () => {
  const schedule = { days: [1, 3, 5], time: '06:15' }; // Mon, Wed, Fri
  test('flags class days from today on with no live class workout; nothing without a schedule', () => {
    const wed = p(TODAY, maya); // personal only: still no class workout
    const fri = p('2026-12-11', { type: 'class' }, 'unpublished'); // unpublished doesn't count
    const w = weekAgenda([wed, fri], TODAY, TODAY, { kind: 'all' }, schedule);
    expect(w.filter((d) => d.classDay).map((d) => d.date)).toEqual(['2026-12-07', '2026-12-09', '2026-12-11']);
    expect(w.filter((d) => d.noClassYet).map((d) => d.date)).toEqual(['2026-12-09', '2026-12-11']); // Mon has passed
    const covered = weekAgenda([p('2026-12-11')], TODAY, TODAY, { kind: 'client', clientId: 'c_maya' }, schedule);
    expect(covered.find((d) => d.date === '2026-12-11')!.noClassYet).toBe(false); // the filter doesn't hide a class
    expect(weekAgenda([], TODAY, TODAY, { kind: 'all' }).some((d) => d.classDay || d.noClassYet)).toBe(false);
    expect(isClassDay('2026-12-12', schedule)).toBe(false);
  });
  test('with two classes, a class day is flagged until each class has a workout', () => {
    const ks = [{ id: 'k6', name: '6 am class', time: '06:00', memberIds: [] }, { id: 'k7', name: '7 am class', time: '07:00', memberIds: [] }];
    const day = (pubs: Parameters<typeof weekAgenda>[0]) => weekAgenda(pubs, TODAY, TODAY, { kind: 'all' }, schedule, ks).find((d) => d.date === TODAY)!;
    expect(day([]).noClassYet).toBe(true);
    const six = day([p(TODAY, { type: 'class', classIds: ['k6'] })]);
    expect([six.noClassYet, six.missing.map((k) => k.name)]).toEqual([true, ['7 am class']]);
    expect(day([p(TODAY, { type: 'class', classIds: ['k6', 'k7'] })]).noClassYet).toBe(false);
    expect(day([p(TODAY, { type: 'class' })]).noClassYet).toBe(false); // no classIds = every class
  });
  test('class time and the next class', () => {
    expect(classTime('06:15')).toBe('6:15 am');
    expect(classTime('12:00')).toBe('12:00 pm');
    expect(classTime('19:30')).toBe('7:30 pm');
    expect(classTime(null)).toBe('');
    const later = p('2026-12-11'), sooner = p('2026-12-10'), past = p('2026-12-08'), mine = p(TODAY, maya);
    expect(nextClass([later, sooner, past, mine], TODAY)).toBe(sooner);
  });
});
