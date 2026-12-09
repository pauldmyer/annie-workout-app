import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import type { Step } from '../../shared/types';

// The steps a timer actually runs: the workout's compiled steps, with an optional "Get ready"
// lead-in first. The lead-in is not part of the workout: totals, progress and the preview's
// time never include it. Pure, so it is easy to test.

export type RunStep = Step & { lead?: true };

export const LEAD_IN = TIMER_DEFAULTS.leadIn;
/** The lead-in's length: the phrase, then the 10-second count. "Starting warm-up in …" is a little longer. */
export const leadInSeconds = (warmup = false) => LEAD_IN.countSeconds + (warmup ? LEAD_IN.warmupPhraseSeconds : LEAD_IN.phraseSeconds);

export function withLeadIn(steps: readonly Step[]): RunStep[] {
  const first = steps.find((s) => s.kind === 'work');
  if (!LEAD_IN.enabled || !first) return [...steps];
  // "Starting warm-up in ten seconds." when the workout opens with its warm-up (Luke, Dec 8 2026).
  const warmup = !!steps[0]?.warmup;
  const lead: RunStep = {
    kind: 'work', // never +30 (that's rests only); never "halfway" (excluded by `lead`)
    name: 'Get ready',
    cue: first.cue,
    seconds: leadInSeconds(warmup),
    section: -2,
    sectionName: 'Get ready',
    round: 1,
    rounds: 1,
    block: 'Get ready',
    lead: true,
    ...(warmup ? { warmup: true } : {}),
  };
  return [lead, ...steps];
}

/** Seconds of the workout itself before step `i` (the lead-in counts as zero). */
export function workoutOffsets(steps: readonly RunStep[]): number[] {
  let at = 0;
  return steps.map((s) => { const o = at; if (!s.lead) at += s.seconds; return o; });
}

/**
 * Does this step end with the countdown (beeps or "three, two, one")? Exercises, block items and
 * the lead-in do. Rests, switches and breaks don't, unless TIMER_DEFAULTS.countdownInRests is on
 * (Paul, Dec 6 2026: "Only end of exercises"). On screen the clock looks the same either way.
 */
export const countsDown = (step: RunStep | null | undefined): boolean =>
  !!step && (step.kind !== 'rest' || TIMER_DEFAULTS.countdownInRests);
