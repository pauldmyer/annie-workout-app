// TypeScript port of AnnieTimerReference/dist/engine.js `timer()`.
// The state machine is unchanged: deadline-based (survives late ticks and background
// throttling), catches up across several intervals in one tick, pause keeps remaining
// time, skip advances from "now", +30 s applies only to a rest. The only change is that
// steps come from compile() instead of the reference's three hard-coded moves.
// Reference tests are ported in engine.test.ts; the originals still run via
// `npm run test:reference`.
//
// Extensions (Dec 2026): a 3-second countdown option alongside 10 and 5, setCountdown()
// so a client can change it mid-workout, and an opt-in 'halfway' event. None of them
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

export interface Timer<S> {
  start(): void;
  pause(): void;
  skip(): void;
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
