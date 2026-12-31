// ─────────────────────────────────────────────────────────────────────────────
// EVERY template and timer default lives in this one file.
//
// Values marked "pending Paul" come from Luke and Paul's call (Dec 2026) and still wait on
// Paul's Google Doc "Annie's Workout App: Workout Templates to Confirm". Values marked
// "Paul, Dec 6 2026" are his answers in that doc.
// docs/open-decisions.md lists each one. When Paul answers, change the values HERE ONLY,
// then run `npm test` (the template totals are pinned in shared/templates.test.ts) and
// update those expected totals if the change is intended.
// ─────────────────────────────────────────────────────────────────────────────

// ── Timer ────────────────────────────────────────────────────────────────────

export const TIMER_DEFAULTS = {
  /** Countdown length for a device that hasn't chosen one. Options are 10, 5 and 3. (Paul, Dec 6 2026: 3) */
  countdownSeconds: 3 as 10 | 5 | 3,
  /**
   * "beeps" = tones (default since Dec 4 2026, Luke); "voice" = the approved spoken count.
   * Paul's doc (Dec 6 2026) said yes to a spoken "3, 2, 1", but that row was written before Luke
   * switched to beeps. Beeps stay until Luke and Paul pick one.
   */
  countdownStyle: 'beeps' as 'voice' | 'beeps',
  /**
   * Play the countdown at the end of rests (Rest, Switch, Break) too? Paul, Dec 6 2026: "Only end
   * of exercises", so a rest runs out quietly and the next "Start …" marks the change. Exercises
   * and block items (cardio, run, plank, stretches) and the "Get ready" lead-in keep it.
   */
  countdownInRests: false,
  halfway: {
    /** Play "That's halfway" in work intervals. (Paul, Dec 6 2026: yes) */
    enabled: true,
    /** Also in block items: cardio, run/carry, plank, stretches. (Paul, Dec 6 2026: "just during regular exercise") */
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
    /**
     * Room before the count starts. 0 (Luke, Dec 8 2026): the count starts the moment Start is tapped,
     * and "Starting in ten seconds." (1.3 s) / "Starting warm-up in ten seconds." (1.63 s) plays over it.
     * It was 1.8 s and 2.2 s, which held the clock on 10 after the tap.
     */
    phraseSeconds: 0,
    warmupPhraseSeconds: 0,
  },
  /** Show the NEXT move's animation during a rest (under "Up next"). (pending Paul) */
  artDuringRest: true,
};

// ── Workouts ─────────────────────────────────────────────────────────────────

export type TemplateId = '4x2' | '3x3' | 'friday' | 'blank';

/** Work and rest for every move unless a workout, set, round or move says otherwise. (Paul, Dec 6 2026: yes) */
export const DEFAULT_WORK_SECONDS = 45;
export const DEFAULT_REST_SECONDS = 15;

export interface ItemDefault { name: string; kind: 'work' | 'rest'; seconds: number; cue?: string; halfway?: boolean }

/** Runs after each of sets 1–3 in the 4x2 and 3x3, replacing the set's last rest. (Paul, Dec 6 2026: 3:45) */
export const BETWEEN_SETS = {
  name: 'Between sets',
  items: [
    { name: 'Rest', kind: 'rest', seconds: 15 },
    { name: 'Cardio', kind: 'work', seconds: 30, cue: 'Annie calls the cardio move.' },
    { name: 'Rest', kind: 'rest', seconds: 15 },
    { name: 'Run or Farmer Carry', kind: 'work', seconds: 60, cue: 'Run, or carry heavy dumbbells at your sides.' },
    { name: 'Break', kind: 'rest', seconds: 105 },
  ] as ItemDefault[],
};

/**
 * The 14 stretches that end a workout, in order (Paul's doc, Dec 6 2026). The repeated names are
 * the second side. Each one says its own name ("Start child's pose."): tools/render-names.py →
 * BLOCK_ITEMS. If a name changes here, render its clip again.
 */
export const STRETCHES = {
  names: [
    'Child’s Pose', 'Cat Cow',
    'Straight Leg Up', 'Leg Crossover', 'Figure 4',
    'Straight Leg Up', 'Leg Crossover', 'Figure 4',
    'Runner Lunge', 'Pull Back', 'Runner Lunge', 'Pull Back',
    'Standing Quad Stretch', 'Standing Quad Stretch',
  ],
  /** 0:30 each. (Luke, Dec 8 2026) */
  seconds: 30,
  /** Rest between stretches, in seconds. 0 = straight from one to the next. (Luke, Dec 8 2026: no breaks) */
  restBetween: 0,
};

/**
 * The warm-up Annie leads before every class (Paul, Dec 8 2026): 20 s per move, no breaks, in this order.
 * Then a 1:00 break before Set 1 (Luke, Dec 8). It starts every new 4x2, 3x3 and from-scratch workout,
 * right after the "Get ready" lead-in; not the Friday Circuit unless Settings → Admin → Warm-up & stretches
 * says so (Luke: "they don't do it on Friday"). Annie edits each workout's warm-up in the builder and the
 * default in Settings. A block, so "That's halfway" isn't called during it (Luke, Dec 8).
 * "Slow Squats (Air Squats)" is her Bodyweight Squat; "Walk-Outs", "Front Lunge Twist" and
 * "Cross Body Toe Touch" were added to the bank for it.
 */
export const WARMUP = {
  name: 'Warm-up',
  seconds: 20,
  moves: [
    { exerciseId: 'high-knees', name: 'High Knees' },
    { exerciseId: 'bodyweight-squat', name: 'Bodyweight Squat' },
    { exerciseId: 'bird-dog', name: 'Bird Dog' },
    { exerciseId: 'walk-outs', name: 'Walk-Outs' },
    { exerciseId: 'jumping-jacks', name: 'Jumping Jacks' },
    { exerciseId: 'front-lunge-twist', name: 'Front Lunge Twist' },
    { exerciseId: 'cross-body-toe-touch', name: 'Cross Body Toe Touch' },
    { exerciseId: 'squat-jumps', name: 'Squat Jumps' },
  ],
  breakAfter: { name: 'Break', seconds: 60 },
  onFriday: true, // Paul, Dec 11 2026: Friday Circuits start with the warm-up too (was off)
};

/** Every closing with the plank (4x2, 3x3, and Plank & stretch picked in the builder): a 0:15 rest after the last core move (Luke, Dec 31 2026; it went straight in before), the plank, then the stretches. */
export const CLOSING_PLANK_AND_STRETCH = {
  name: 'Plank & stretch',
  restBefore: { name: 'Rest', kind: 'rest', seconds: 15 } as ItemDefault,
  // 1:00, and the only closing item with "That's halfway" (Paul, Dec 8 2026). Stretches 0:30 each, no breaks.
  plank: { name: 'Plank', kind: 'work', seconds: 60, cue: 'Elbows under the shoulders, squeeze, hips level.', halfway: true } as ItemDefault,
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
  /** After every round except the last, replacing the last station's switch. Break 1:30 (Paul, Dec 6 2026). */
  betweenRounds: {
    name: 'Between rounds',
    unconfirmed: 'Pending Paul: the run’s length (1:30 here; the 4x2’s run is 1:00).',
    items: [
      { name: 'Run', kind: 'work', seconds: 90 },
      { name: 'Break', kind: 'rest', seconds: 90 },
    ] as ItemDefault[],
  },
  /** Closing: stretches. A plank too? Open question in Paul's doc. (pending Paul) */
  closingPlank: false,
  closingName: 'Stretch',
  closingUnconfirmed: 'Pending Paul: does the Friday Circuit end with a plank too?',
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
    summary: 'Warm-up · 3 sets of 4 moves, 2× through · core set · plank & 14 stretches',
    sets: [{ moves: 4, rounds: 2 }, { moves: 4, rounds: 2 }, { moves: 4, rounds: 2 }, { moves: 4, rounds: 2, label: 'Core finisher · on the floor' }],
    betweenSets: true,
    closing: 'plank-and-stretch',
  },
  '3x3': {
    title: '3x3',
    summary: 'Warm-up · 3 sets of 3 moves, 3× through · core set of 3, 2× · plank & 14 stretches',
    // Core: 3 moves, 2× (Paul, Dec 6 2026: "I think it is only three exercises two times through").
    sets: [{ moves: 3, rounds: 3 }, { moves: 3, rounds: 3 }, { moves: 3, rounds: 3 }, { moves: 3, rounds: 2, label: 'Core finisher · on the floor' }],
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
    summary: 'Warm-up · one empty set, 45 s work / 15 s rest · stretches. For anything custom.',
    sets: [{ moves: 0, rounds: 2 }],
    betweenSets: false,
    closing: 'stretch',
  },
};

/**
 * Filled examples from Annie's cards. Blank has none. The 4x2 and 3x3 use a card from CIRCUITS
 * (shared/templates.ts); the Friday Circuit lists its 13 stations in order.
 */
export const EXAMPLES: Partial<Record<TemplateId, { card?: string; title?: string; stations?: (string | [string, string])[]; note: string }>> = {
  '4x2': {
    card: 'c01',
    note: 'Example: card #01 Back, Biceps & Legs. The card says 2:30 rest between sets; this example uses the 4x2 between-set block instead.',
  },
  '3x3': {
    card: 'ubbq',
    note: 'Example: card “Upper Back, Biceps & Quads 3×3”, as printed.',
  },
  /**
   * The Friday Circuit from Dec 11 2026: Paul's photo of the 13 station cards, in station order (Luke, Dec 11 2026).
   * A pair is an "or" move (the card's "Bike or Run"). Eleven of the moves weren't in the bank; their cues are Claude's best guess for Annie to check.
   */
  friday: {
    title: 'Friday Circuit, Dec 11',
    stations: [
      'trx-tricep-extension', 'quad-raises-on-bench', 'kettlebell-swing', 'chest-press-on-bench', 'med-ball-slams',
      'glute-bridge-skull-crusher', ['bike', 'run'], 'squat-3-pulse', 'full-sit-up-with-weight', 'curtsy-to-3-tri-kickbacks',
      'balance-squats', '5-push-ups-to-10-mountain-climbers', ['battle-rope', 'jump-rope'],
    ],
    note: 'Example: the Friday Circuit of Dec 11 2026, from Paul’s photo of the 13 station cards.',
  },
};

// ── Publishing ───────────────────────────────────────────────────────────────

export const PUBLISH_DEFAULTS = {
  /**
   * The day Preview & send starts on: null = none, the trainer picks one (the button waits for it).
   * Luke, Dec 7 2026: no day preselected, so nothing goes out on a day nobody chose. (Before: 1 =
   * tomorrow, Paul, Dec 6 2026.) Opened from Schedule, that day is still filled in.
   */
  daysAhead: null as number | null,
};
