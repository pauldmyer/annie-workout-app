// TypeScript port of AnnieTimerReference/dist/engine.js `timer()`.
// The state machine is unchanged: deadline-based (survives late ticks and background
// throttling), catches up across several intervals in one tick, pause keeps remaining
// time, skip advances from "now", +30 s applies only to a rest. The only change is that
// steps come from compile() instead of the reference's three hard-coded moves.
// Reference tests are ported in engine.test.ts; the originals still run via
// `npm run test:reference`.
//
// Extensions (Dec 2026): a 3-second countdown option alongside 10 and 5, setCountdown()
// so a client can change it mid-workout, an opt-in 'halfway' event, and back() (a music
// player's back button; rules in backTarget() and docs/timing-rules.md → Back). None of them
// changes the behaviours above; without the halfway option the events are exactly as before.

export interface TimerStep {
  kind: 'work' | 'rest';
  seconds: number;
}

export type Phase = 'ready' | 'running' | 'paused' | 'done';
export type TickEvent = null | 'count' | 'intervalEnd' | 'done' | 'halfway';
export type CountdownSeconds = 10 | 5 | 3;
/** 10 (default), 5 or 3. Anything else, including older saved settings, means 10. */
export const countdownSeconds = (v: unknown): CountdownSeconds => (v === 5 || v === 3 ? v : 10);

export interface TimerView<S> {
  phase: Phase;
  index: number;
  left: number;
  length: number;
  current: S | null;
  next: S | null;
}

/** Opt-in "That's halfway" (docs/timing-rules.md). Fires at most once per interval. */
export interface HalfwayRule<S> {
  /** Which steps get it (work intervals; block items only if configured). */
  eligible(step: S): boolean;
  /** Skip intervals shorter than this, in seconds. */
  minSeconds: number;
  /** Skip if the midpoint is closer than this to the countdown starting, in seconds. */
  clearOfCountdown: number;
}
/** A tick that notices the midpoint later than this (a throttled tab) stays quiet. */
const HALFWAY_LATE_MS = 1000;

/**
 * Back within this long of a work interval's start, or of the previous Back, goes to the previous
 * work interval; later than this, it restarts the current one (docs/timing-rules.md → Back).
 */
export const BACK_WINDOW_MS = 3000;

/** Where Back goes: a step index, and whether that is the step already showing (a restart). */
export interface BackTarget {
  index: number;
  restart: boolean;
}

/**
 * Where Back goes, as a pure function of the position. Like a music player's back button:
 * - a work step (an exercise, a block item, the lead-in) more than BACK_WINDOW_MS in: restart it;
 * - within its first BACK_WINDOW_MS, or within BACK_WINDOW_MS of the previous Back: the start of
 *   the previous work step, passing over any rests, switches and breaks in between;
 * - a rest, switch or break: the start of the work step just finished;
 * - nothing earlier (the lead-in itself, or the first step): restart the first step;
 * - after the end: the start of the last work step. Before Start: nowhere (null).
 * `elapsedMs` is how far into the current step the clock is; `sinceBackMs` is the time since the
 * last Back (Infinity if none).
 */
export function backTarget(steps: readonly TimerStep[], at: { phase: Phase; index: number; elapsedMs: number; sinceBackMs: number }): BackTarget | null {
  const { phase, index } = at;
  const previousWork = (before: number) => {
    for (let i = before - 1; i >= 0; i--) if (steps[i]!.kind === 'work') return i;
    return -1;
  };
  if (phase === 'ready' || !steps.length) return null;
  if (phase === 'done') {
    const last = previousWork(steps.length);
    return last < 0 ? null : { index: last, restart: false };
  }
  const current = steps[index]!;
  if (current.kind === 'work' && at.elapsedMs > BACK_WINDOW_MS && at.sinceBackMs > BACK_WINDOW_MS) return { index, restart: true };
  const previous = previousWork(index);
  const target = previous < 0 ? 0 : previous;
  return { index: target, restart: target === index };
}

export interface Timer<S> {
  start(): void;
  pause(): void;
  skip(): void;
  /**
   * Back: restart this work step, or go to the start of the previous one (backTarget). Starts it
   * from now, like skip; while paused it moves and stays paused; after the end it runs again.
   */
  back(): void;
  /** Where Back would go right now (for its label), without moving. */
  peekBack(): BackTarget | null;
  addRest(): void;
  /** Change the countdown length, also while running. Takes effect from the next whole second. */
  setCountdown(seconds: number): void;
  tick(): TickEvent;
  view(): TimerView<S>;
}

export function createTimer<S extends TimerStep>(steps: readonly S[], now: () => number, countdownOption = 10, halfway?: HalfwayRule<S>): Timer<S> {
  let countdown: CountdownSeconds = countdownSeconds(countdownOption);
  let index = 0;
  let phase: Phase = steps.length ? 'ready' : 'done';
  let end = 0;
  let left = (steps[0]?.seconds ?? 0) * 1000;
  let length = left;
  let count = -1;
  /** The midpoint of the current interval has passed (cue played or deliberately skipped). */
  let halfDone = false;
  /** When Back was last pressed (now() time). */
  let lastBack = -Infinity;

  function advance(anchor: number) {
    index++;
    if (index === steps.length) {
      phase = 'done';
      left = 0;
      return;
    }
    length = left = steps[index]!.seconds * 1000;
    end = anchor + left;
    count = -1;
    halfDone = false;
  }

  /** Back's destination from the current state (call update() first for an up-to-the-tick answer). */
  function whereBack(t: number) {
    return backTarget(steps, { phase, index, elapsedMs: phase === 'done' ? 0 : length - left, sinceBackMs: t - lastBack });
  }

  function update(): TickEvent {
    if (phase !== 'running') return null;
    const t = now();
    const previousIndex = index;
    while (phase === 'running' && t >= end) advance(end);
    if ((phase as Phase) === 'done') return 'done';
    left = end - t;
    if (index !== previousIndex) return 'intervalEnd';
    if (halfway && !halfDone && left <= length / 2) {
      // Once past the midpoint, never again for this interval: not after resume, not after a late tick.
      halfDone = true;
      const step = steps[index]!;
      const clear = length / 2 - countdown * 1000 >= halfway.clearOfCountdown * 1000;
      if (halfway.eligible(step) && length >= halfway.minSeconds * 1000 && clear && length / 2 - left <= HALFWAY_LATE_MS) return 'halfway';
    }
    const second = Math.ceil(left / 1000);
    if (second <= countdown && second > 0 && count !== second) {
      count = second;
      return 'count';
    }
    return null;
  }

  return {
    start() {
      if (phase !== 'ready' && phase !== 'paused') return;
      end = now() + left;
      phase = 'running';
    },
    pause() {
      if (phase !== 'running') return;
      update();
      if (phase === 'running') phase = 'paused';
    },
    skip() {
      if (phase !== 'running' && phase !== 'paused') return;
      advance(now());
    },
    back() {
      if (phase === 'ready') return;
      // Bring the clock up to date first (like pause), so a tick that is due lands before deciding.
      if (phase === 'running') update();
      const t = now();
      const target = whereBack(t);
      if (!target) return;
      index = target.index;
      // Full length again: a "+30" added to a rest is dropped once Back moves past it.
      length = left = steps[index]!.seconds * 1000;
      count = -1;
      halfDone = false;
      lastBack = t;
      if (phase === 'done') phase = 'running';
      if (phase === 'running') end = t + left; // from now, like skip; paused keeps `left` for start()
    },
    peekBack() {
      return whereBack(now());
    },
    addRest() {
      if ((phase === 'running' || phase === 'paused') && steps[index]!.kind === 'rest') {
        left += 30000;
        length += 30000;
        end += 30000;
        count = -1;
      }
    },
    setCountdown(seconds: number) {
      countdown = countdownSeconds(seconds);
    },
    tick: update,
    view() {
      return { phase, index, left, length, current: steps[index] ?? null, next: steps[index + 1] ?? null };
    },
  };
}
