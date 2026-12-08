import type { Workout } from './types';

/** Pending values (template-defaults.ts, docs/open-decisions.md): kept in the data, shown only on the dev bar, never in the app. */
export function unconfirmedOf(w: Workout): string[] {
  const notes = [...w.sections.flatMap((s) => [s.unconfirmed, s.after?.unconfirmed, s.betweenRounds?.unconfirmed]), w.closing?.unconfirmed];
  return [...new Set(notes.filter((n): n is string => !!n))];
}
