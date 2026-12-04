// ─────────────────────────────────────────────────────────────────────────────
// EVERY template and timer default lives in this one file.
//
// Values marked "pending Paul" come from Luke and Paul's call (Dec 2026) and wait on
// Paul's Google Doc "Annie's Workout App: Workout Templates to Confirm".
// docs/open-decisions.md lists each one. When Paul answers, change the values HERE ONLY,
// then run `npm test` (the template totals are pinned in shared/templates.test.ts) and
// update those expected totals if the change is intended.
// ─────────────────────────────────────────────────────────────────────────────

// ── Timer ────────────────────────────────────────────────────────────────────

export const TIMER_DEFAULTS = {
  /** Countdown length for a device that hasn't chosen one. Options are 10, 5 and 3. (pending Paul) */
  countdownSeconds: 3 as 10 | 5 | 3,
  /** "voice" = the approved spoken count; "beeps" = tones. (pending Paul) */
  countdownStyle: 'voice' as 'voice' | 'beeps',
  halfway: {
    /** Play "That's halfway" in work intervals. (pending Paul) */
    enabled: true,
    /** Also in block items: cardio, run/carry, plank, stretches. Open question in Paul's doc. (pending Paul) */
    inBlocks: false,
    /** No halfway cue in intervals shorter than this, in seconds. (pending Paul) */
    minIntervalSeconds: 10,
    /** No halfway cue if the midpoint is closer than this to the countdown starting, in seconds. (pending Paul) */
    clearOfCountdownSeconds: 1.5,
    /** How long the on-screen "Halfway" label stays up, in seconds. */
    labelSeconds: 2.5,
  },
};
