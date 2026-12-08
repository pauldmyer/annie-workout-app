import { monthGrid, weekDays } from './calendar';
import type { AppSettings, Audience } from './types';

// Studio → Schedule: what goes on which day, pure and testable (shared/schedule.test.ts).
// Weeks run Sunday → Saturday (shared/calendar.ts).

/** What a Schedule card needs from a publication. */
export interface Scheduled { id: string; date: string; publishedAt: string; status: 'live' | 'unpublished'; audience: Audience }

/** All / the class / one client's own. */
export type ScheduleFilter = { kind: 'all' } | { kind: 'class' } | { kind: 'client'; clientId: string };
export function matchesFilter(p: Scheduled, f: ScheduleFilter): boolean {
  if (f.kind === 'all') return true;
  if (f.kind === 'class') return p.audience.type === 'class';
  return p.audience.type === 'person' && p.audience.clientId === f.clientId;
}

/** Within a day: live before unpublished, class before personal, then in the order published. */
export const dayOrder = (a: Scheduled, b: Scheduled) =>
  Number(a.status !== 'live') - Number(b.status !== 'live') || Number(a.audience.type !== 'class') - Number(b.audience.type !== 'class') || a.publishedAt.localeCompare(b.publishedAt);

export interface AgendaDay<T> { date: string; items: T[]; past: boolean; today: boolean; classDay: boolean; noClassYet: boolean }

/** The class meets on this day of the week (Settings → Admin → Class schedule). */
export const isClassDay = (date: string, schedule: AppSettings['classSchedule'] | undefined) =>
  !!schedule?.days.includes(new Date(date + 'T12:00:00').getDay());

/**
 * One week, Sunday → Saturday, for the agenda. `noClassYet`: a class day from today on with no live
 * class workout (the flag "Wed: no class workout yet"). The flag ignores the filter, so a client
 * filter never hides a missing class.
 */
export function weekAgenda<T extends Scheduled>(all: readonly T[], anchor: string, today: string, filter: ScheduleFilter, schedule?: AppSettings['classSchedule']): AgendaDay<T>[] {
  return dayList(weekDays(anchor), all, today, filter, schedule);
}

/** The month grid's weeks (whole weeks covering the month), each day like the agenda's. */
export function monthAgenda<T extends Scheduled>(all: readonly T[], anchor: string, today: string, filter: ScheduleFilter, schedule?: AppSettings['classSchedule']): AgendaDay<T>[][] {
  return monthGrid(anchor).map((week) => dayList(week, all, today, filter, schedule));
}

function dayList<T extends Scheduled>(days: string[], all: readonly T[], today: string, filter: ScheduleFilter, schedule?: AppSettings['classSchedule']): AgendaDay<T>[] {
  const byDay = new Map<string, T[]>();
  for (const p of all) byDay.set(p.date, [...(byDay.get(p.date) ?? []), p]);
  return days.map((date) => {
    const onDay = byDay.get(date) ?? [];
    const classDay = isClassDay(date, schedule);
    return {
      date,
      items: onDay.filter((p) => matchesFilter(p, filter)).sort(dayOrder),
      past: date < today,
      today: date === today,
      classDay,
      noClassYet: classDay && date >= today && !onDay.some((p) => p.status === 'live' && p.audience.type === 'class'),
    };
  });
}

/** The next live class workout from today on (Workouts → "Next up"). */
export function nextClass<T extends Scheduled>(all: readonly T[], today: string): T | undefined {
  return all.filter((p) => p.status === 'live' && p.audience.type === 'class' && p.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt))[0];
}

/** "6:15 am" from "06:15". */
export function classTime(hhmm: string | null | undefined): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
