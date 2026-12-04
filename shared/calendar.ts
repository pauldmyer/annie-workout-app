import { addDays } from './dates';

// Calendar arithmetic on YYYY-MM-DD days (weeks run Sunday → Saturday). Pure and testable.

const dow = (iso: string) => new Date(iso + 'T12:00:00').getDay();
const pad = (n: number) => String(n).padStart(2, '0');

/** The Sunday that starts the week containing `iso`. */
export const weekStart = (iso: string) => addDays(iso, -dow(iso));
/** The seven days, Sunday → Saturday, of the week containing `iso`. */
export const weekDays = (iso: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));
export const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
export function monthEnd(iso: string): string {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  return `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`;
}
/** Same day of the month `n` months away (clamped to the month's length). */
export function addMonths(iso: string, n: number): string {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}
/** The month grid: whole weeks (Sunday → Saturday) covering the month, including edge days. */
export function monthGrid(iso: string): string[][] {
  const first = weekStart(monthStart(iso));
  const last = monthEnd(iso);
  const weeks: string[][] = [];
  for (let d = first; d <= last; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  return weeks;
}
export const inMonth = (day: string, month: string) => day.slice(0, 7) === month.slice(0, 7);

/** Items grouped by day (keeps each day's order). */
export function byDay<T extends { date: string }>(items: readonly T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) m.set(it.date, [...(m.get(it.date) ?? []), it]);
  return m;
}

export type DateFilter = 'all' | 'this-week' | 'last-week' | 'this-month' | 'last-month' | { from: string; to: string };
/** The inclusive day range a filter covers, relative to `today`; null = all time. */
export function rangeOf(f: DateFilter, today: string): { from: string; to: string } | null {
  if (f === 'all') return null;
  if (f === 'this-week') return { from: weekStart(today), to: addDays(weekStart(today), 6) };
  if (f === 'last-week') return { from: addDays(weekStart(today), -7), to: addDays(weekStart(today), -1) };
  if (f === 'this-month') return { from: monthStart(today), to: monthEnd(today) };
  if (f === 'last-month') { const m = addMonths(today, -1); return { from: m, to: monthEnd(m) }; }
  return f.from <= f.to ? f : { from: f.to, to: f.from };
}
export const within = (day: string, r: { from: string; to: string } | null) => !r || (day >= r.from && day <= r.to);

/** "Nov 29 – Dec 5, 2026" / "Dec 27, 2026 – Jan 2, 2027". */
export function weekLabel(iso: string): string {
  const [a, b] = [weekDays(iso)[0]!, weekDays(iso)[6]!];
  const f = (d: string, year: boolean) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
  return a.slice(0, 4) === b.slice(0, 4) ? `${f(a, false)} – ${f(b, true)}` : `${f(a, true)} – ${f(b, true)}`;
}
export const monthLabel = (iso: string) => new Date(monthStart(iso) + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
