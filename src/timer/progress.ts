import { createTimer, type HalfwayRule, type Timer, type TimerStep } from './engine';

// Where a paused workout was, kept on this device, so reopening the timer picks up there instead of
// starting over (Annie, Dec 23 2026: the phone locked during a pause, and the iPhone had closed the
// app by the time she came back). Saved whenever the timer pauses (Pause, or leaving the screen);
// cleared at the end, on Start again, and when she closes the timer herself. Never sent anywhere.

const KEY = 'annie.progress';
/** A workout paused longer ago than this starts fresh. */
export const PROGRESS_MAX_AGE_MS = 3 * 60 * 60 * 1000;

export interface Progress {
  /** Which workout, how it was started (station, TV board), and how many steps: must all match. */
  key: string;
  steps: number;
  index: number;
  /** Milliseconds left in that step. */
  left: number;
  /** When it was saved (Date.now()). */
  at: number;
}

export function saveProgress(key: string, steps: number, index: number, left: number) {
  try { localStorage.setItem(KEY, JSON.stringify({ key, steps, index, left, at: Date.now() } satisfies Progress)); } catch { /* private mode */ }
}

export function clearProgress(key: string) {
  try { if (loadRaw()?.key === key) localStorage.removeItem(KEY); } catch { /* private mode */ }
}

function loadRaw(): Progress | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Progress | null; } catch { return null; }
}

/** The saved place for this workout, if it's recent and still fits these steps. */
export function loadProgress(key: string, steps: number, now = Date.now()): Progress | null {
  const p = loadRaw();
  if (!p || p.key !== key || p.steps !== steps) return null;
  if (!(now - p.at >= 0 && now - p.at < PROGRESS_MAX_AGE_MS)) return null;
  if (!Number.isInteger(p.index) || p.index < 0 || p.index >= steps || !(p.left > 0)) return null;
  return p;
}

/**
 * A timer paused at step `index` with `leftMs` to go, built by playing Start, Skip and Pause through
 * the ordinary engine on a private clock (like the live replay), so it behaves exactly like one that
 * got there by itself. More time than the step's length means "+30"s on a rest: they're added again.
 */
export function timerAt<S extends TimerStep>(steps: readonly S[], index: number, leftMs: number, now: () => number, countdown: number, halfway?: HalfwayRule<S>): Timer<S> {
  let at: number | null = 0;
  const timer = createTimer(steps, () => at ?? now(), countdown, halfway);
  if (!steps.length) return timer;
  timer.start();
  for (let i = 0; i < index; i++) timer.skip();
  let length = steps[index]!.seconds * 1000;
  if (steps[index]!.kind === 'rest') for (let i = 0; i < 100 && length < leftMs; i++) { timer.addRest(); length += 30_000; }
  at = length - Math.min(Math.max(leftMs, 1), length);
  timer.tick(); // quietly up to the saved moment (any cue it would have played is dropped)
  timer.pause();
  at = null;
  return timer;
}

/** The key for one way of running a workout: its id, the starting station (0: none) and the screen. */
export function progressKeyFor(pubId: string, start: number | undefined, screen: 'solo' | 'tv' | 'board') {
  return `${pubId}:${start ?? 0}:${screen}`;
}

/** A station circuit paused on this phone: the station it was started from, so the picker is skipped. */
export function savedStation(pubId: string, now = Date.now()): number | null {
  const p = loadRaw();
  if (!p || now - p.at < 0 || now - p.at >= PROGRESS_MAX_AGE_MS) return null;
  const m = /^(.*):(\d+):solo$/.exec(p.key);
  return m && m[1] === pubId && Number(m[2]) > 0 ? Number(m[2]) : null;
}
