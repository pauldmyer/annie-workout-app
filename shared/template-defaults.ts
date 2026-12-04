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
  /** "beeps" = tones (default since Dec 4 2026, Luke); "voice" = the approved spoken count. (pending Paul) */
  countdownStyle: 'beeps' as 'voice' | 'beeps',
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
  /**
   * "Get ready" before the first exercise (on Start and Start again; not on Resume). Not part of the
   * workout's time. The voice says "Starting in ten seconds.", then a 10-second timer runs and ends
   * with the device's usual countdown (default: three low beeps, then the high one). (Luke, Dec 4 2026)
   */
  leadIn: {
    enabled: true,
    /** The timer after the phrase. If this changes, re-render "Starting in … seconds." (tools/render-names.py). */
    countSeconds: 10,
    /** Room for "Starting in ten seconds." (1.3 s) before the timer starts. */
    phraseSeconds: 1.8,
  },
  /** Show the NEXT move's animation during a rest (under "Up next"). (pending Paul) */
  artDuringRest: true,
};

// ── Workouts ─────────────────────────────────────────────────────────────────

export type TemplateId = '4x2' | '3x3' | 'friday' | 'blank';

/** Work and rest for every move unless a workout, set, round or move says otherwise. */
export const DEFAULT_WORK_SECONDS = 45;
export const DEFAULT_REST_SECONDS = 15;

export interface ItemDefault { name: string; kind: 'work' | 'rest'; seconds: number; cue?: string }

/** Runs after each of sets 1–3 in the 4x2 and 3x3, replacing the set's last rest. (pending Paul) */
export const BETWEEN_SETS = {
  name: 'Between sets',
  unconfirmed: 'From Luke and Paul’s call, pending Paul’s template doc: order and times of the between-set block.',
  items: [
    { name: 'Rest', kind: 'rest', seconds: 15 },
    { name: 'Cardio', kind: 'work', seconds: 30, cue: 'Annie calls the cardio move.' },
    { name: 'Rest', kind: 'rest', seconds: 15 },
    { name: 'Run or Farmer Carry', kind: 'work', seconds: 90, cue: 'Run, or carry heavy dumbbells at your sides.' },
    { name: 'Break', kind: 'rest', seconds: 90 },
  ] as ItemDefault[],
};

/** The stretches that end a workout. Names are still needed from Annie. (pending Paul) */
export const STRETCHES = {
  count: 14,
  seconds: 30,
  /** Rest between stretches, in seconds. 0 = straight from one to the next. (pending Paul) */
  restBetween: 0,
  nameFor: (n: number) => `Stretch ${n}`,
  cue: 'Name needed from Annie.',
};

/** The 4x2 and 3x3 closing: plank, then the stretches, no rests. (pending Paul) */
export const CLOSING_PLANK_AND_STRETCH = {
  name: 'Plank & stretch',
  unconfirmed: 'Pending Paul’s template doc: plank length, and the names and order of the 14 stretches.',
  plank: { name: 'Plank', kind: 'work', seconds: 60, cue: 'Elbows under the shoulders, squeeze, hips level.' } as ItemDefault,
};

/** The Friday Circuit: 13 stations, the same order each round. (pending Paul) */
export const FRIDAY_CIRCUIT = {
  stations: 13,
  /** One entry per round. `rest` is the switch between stations. (pending Paul) */
  rounds: [
    { work: 60, rest: 15 },
    { work: 60, rest: 15 },
    { work: 30, rest: 10, label: 'Lightning round' },
  ],
  /** After every round except the last, replacing the last station's switch. (pending Paul) */
  betweenRounds: {
    name: 'Between rounds',
    unconfirmed: 'Pending Paul’s template doc: run and break lengths between rounds.',
    items: [
      { name: 'Run', kind: 'work', seconds: 90 },
      { name: 'Break', kind: 'rest', seconds: 120 },
    ] as ItemDefault[],
  },
  /** Closing: stretches. A plank too? Open question in Paul's doc. (pending Paul) */
  closingPlank: false,
  closingName: 'Stretch',
  closingUnconfirmed: 'Pending Paul’s template doc: does the Friday Circuit end with a plank too? Stretch names needed.',
};

/** Set layout per template. `moves` is how many exercises a set is built for (a hint; any number works). */
export const TEMPLATES: Record<TemplateId, {
  title: string;
  summary: string;
  sets: { moves: number; rounds: number; label?: string }[];
  betweenSets: boolean;
  closing: 'plank-and-stretch' | 'stretch' | null;
}> = {
  '4x2': {
    title: '4x2',
    summary: '3 sets of 4 moves, 2× through · core set · plank & 14 stretches',
    sets: [{ moves: 4, rounds: 2 }, { moves: 4, rounds: 2 }, { moves: 4, rounds: 2 }, { moves: 4, rounds: 2, label: 'Core finisher · on the floor' }],
    betweenSets: true,
    closing: 'plank-and-stretch',
  },
  '3x3': {
    title: '3x3',
    summary: '3 sets of 3 moves, 3× through · core set of 4, 2× · plank & 14 stretches',
    sets: [{ moves: 3, rounds: 3 }, { moves: 3, rounds: 3 }, { moves: 3, rounds: 3 }, { moves: 4, rounds: 2, label: 'Core finisher · on the floor' }],
    betweenSets: true,
    closing: 'plank-and-stretch',
  },
  friday: {
    title: 'Friday Circuit',
    summary: '13 stations × 3 rounds · run & break between rounds · lightning round · stretches',
    sets: [],
    betweenSets: false,
    closing: 'stretch',
  },
  blank: {
    title: 'Blank',
    summary: 'One empty set, 45 s work / 15 s rest. For anything custom.',
    sets: [{ moves: 0, rounds: 2 }],
    betweenSets: false,
    closing: null,
  },
};

/** Filled examples from Annie's cards. The Friday Circuit and Blank have none. (pending Paul) */
export const EXAMPLES: Partial<Record<TemplateId, { card: string; note: string; coreFlag?: string }>> = {
  '4x2': {
    card: 'c01',
    note: 'Example: card #01 Back, Biceps & Legs. The card says 2:30 rest between sets; this example uses the 4x2 between-set block instead.',
  },
  '3x3': {
    card: 'ubbq',
    note: 'Example: card “Upper Back, Biceps & Quads 3×3”, as printed.',
    coreFlag: '3 or 4 core exercises? The card prints 3; the 3x3 template has 4.',
  },
};

// ── Publishing ───────────────────────────────────────────────────────────────

export const PUBLISH_DEFAULTS = {
  /** The day Preview & publish starts on: 1 = tomorrow (weekends included). (pending Paul) */
  daysAhead: 1,
};
