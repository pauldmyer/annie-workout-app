import { describe, expect, test } from 'vitest';
import { addMonths, byDay, monthEnd, monthGrid, rangeOf, weekDays, weekLabel, weekStart, within } from './calendar';

describe('weeks (Sunday → Saturday)', () => {
  test('a mid-week day', () => {
    expect(weekStart('2026-12-04')).toBe('2026-11-29'); // Friday → the Sunday before, in November
    expect(weekDays('2026-12-04')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  });
  test('across a year boundary', () => {
    expect(weekDays('2026-12-31')).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(weekStart('2027-01-02')).toBe('2026-12-27');
    expect(weekLabel('2027-01-01')).toBe('Dec 27, 2026 – Jan 2, 2027');
    expect(weekLabel('2026-12-04')).toBe('Nov 29 – Dec 5, 2026');
  });
  test('a Sunday starts its own week; a Saturday ends it', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-29');
    expect(weekStart('2026-12-05')).toBe('2026-11-29');
  });
});

describe('months', () => {
  test('December 2026: whole weeks from Sun Nov 29 to Sat Jan 2', () => {
    const g = monthGrid('2026-12-15');
    expect(g).toHaveLength(5);
    expect(g[0]![0]).toBe('2026-11-29');
    expect(g.at(-1)!.at(-1)).toBe('2027-01-02');
    expect(g.flat()).toContain('2026-12-31');
  });
  test('February in a leap year and not', () => {
    expect(monthEnd('2028-02-10')).toBe('2028-02-29');
    expect(monthEnd('2027-02-10')).toBe('2027-02-28');
    expect(monthGrid('2026-02-01')).toHaveLength(4); // Feb 2026: starts on a Sunday, 28 days → exactly 4 weeks
    expect(monthGrid('2027-02-01')).toHaveLength(5); // Feb 2027 starts on a Monday → 5 rows (Jan 31 … Mar 6)
    expect(monthGrid('2027-02-01')[0]![0]).toBe('2027-01-31');
  });
  test('moving months crosses years', () => {
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-01');
  });
});

describe('grouping and date filters', () => {
  const pubs = [{ id: 'a', date: '2026-12-31' }, { id: 'b', date: '2027-01-01' }, { id: 'c', date: '2026-12-31' }, { id: 'd', date: '2026-11-30' }];
  test('by day keeps order and splits at midnight of the year', () => {
    const m = byDay(pubs);
    expect(m.get('2026-12-31')!.map((p) => p.id)).toEqual(['a', 'c']);
    expect(m.get('2027-01-01')!.map((p) => p.id)).toEqual(['b']);
  });
  test('this week / last week / this month / last month / custom, around New Year', () => {
    const today = '2027-01-01';
    expect(rangeOf('this-week', today)).toEqual({ from: '2026-12-27', to: '2027-01-02' });
    expect(rangeOf('last-week', today)).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(rangeOf('this-month', today)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    expect(rangeOf('last-month', today)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(rangeOf({ from: '2027-01-05', to: '2026-12-30' }, today)).toEqual({ from: '2026-12-30', to: '2027-01-05' });
    expect(pubs.filter((p) => within(p.date, rangeOf('this-week', today))).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(pubs.filter((p) => within(p.date, rangeOf('last-month', today))).map((p) => p.id)).toEqual(['a', 'c']);
    expect(pubs.filter((p) => within(p.date, rangeOf('all', today)))).toHaveLength(4);
  });
});
