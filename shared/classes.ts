import type { Audience, ClassGroup } from './types';

// Annie's classes (Dec 9 2026: a 6 am and a 7 am class). `classes` is Settings → Admin → Classes;
// undefined means not set up yet: one class, and every client is in it (as before classes existed).
// A class workout's `classIds` are the classes it's for; none means every class.

/**
 * Whether this person sees this class workout (the server's rule, in /today and /publications/:id).
 * `forEveryone` is Settings → "Class workouts: Everyone sees every class" (the default since Dec 10 2026).
 */
export function seesClassWorkout(classes: readonly ClassGroup[] | undefined, userId: string, audience: Audience, forEveryone = false): boolean {
  if (audience.type !== 'class') return false;
  if (forEveryone || !classes) return true;
  const mine = classes.filter((c) => c.memberIds.includes(userId));
  if (!mine.length) return false; // in no class: only their own workouts
  return !audience.classIds || audience.classIds.some((id) => mine.some((c) => c.id === id));
}

/** The classes a class workout is for: those named, or all of them (none when classes aren't set up). */
export function classesFor(classes: readonly ClassGroup[] | undefined, audience: Audience): ClassGroup[] {
  if (audience.type !== 'class' || !classes) return [];
  return audience.classIds ? classes.filter((c) => audience.classIds!.includes(c.id)) : [...classes];
}

/**
 * How a class workout's audience reads: "Class" (classes not set up, or just one), "6 am class",
 * "6 am class & 7 am class", or "All classes" (every one of three or more).
 */
export function classLabel(classes: readonly ClassGroup[] | undefined, audience: Audience): string {
  if (!classes || classes.length < 2) return 'Class';
  const to = classesFor(classes, audience);
  if (!to.length) return 'No class';
  if (to.length === classes.length && classes.length > 2) return 'All classes';
  return to.map((c) => c.name).join(' & ');
}
