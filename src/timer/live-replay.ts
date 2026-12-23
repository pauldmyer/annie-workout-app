import { createTimer, type HalfwayRule, type Timer, type TimerStep } from './engine';
import { timerAt } from './progress';
import type { LivePress } from '../../shared/live';

// Where the class TV is, worked out on a phone: the TV's button presses replayed, at their own
// times, through a fresh copy of the timer engine (docs/timing-rules.md → Live class). The engine is
// deadline-based and deterministic, so the same presses at the same times give the same position.
// After the last press the copy runs on this device's clock, like any timer.

/**
 * A timer at the TV's position. `toLocal` turns a press's server time into this device's clock
 * (`now()`); the timer then keeps running on `now()`.
 */
export function replayTimer<S extends TimerStep>(
  steps: readonly S[],
  presses: readonly LivePress[],
  toLocal: (serverMs: number) => number,
  now: () => number,
  countdown: number,
  halfway?: HalfwayRule<S>,
): Timer<S> {
  let at: number | null = null; // while replaying: the press being applied; then the live clock
  const clock = () => at ?? now();
  let timer = createTimer(steps, clock, countdown, halfway);
  for (const p of presses) {
    at = toLocal(p.t);
    // A Resume says where the TV is: go exactly there, whatever was missed before it.
    if (p.a === 'resume' && p.place && p.place.index < steps.length) {
      timer = timerAt(steps, p.place.index, p.place.left, clock, countdown, halfway);
      timer.start();
      continue;
    }
    timer.tick(); // bring the clock up to the press, as the TV's own ticks did
    if (p.a === 'start' || p.a === 'resume') timer.start();
    else if (p.a === 'pause') timer.pause();
    else if (p.a === 'skip') timer.skip();
    else if (p.a === 'back') timer.back();
    else if (p.a === 'addRest') timer.addRest();
  }
  at = null;
  return timer;
}
