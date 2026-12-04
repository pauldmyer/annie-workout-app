import type { Block, Section, SectionKind, Workout } from './types';

let n = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ── Named, editable blocks ──────────────────────────────────────────────

/** Paul's description of the class transition between sets (questionnaire Q1). Order to be confirmed against Seconds Pro. */
export function classTransition(): Block {
  return {
    id: uid('blk'),
    name: 'Between sets',
    preset: 'class-transition',
    unconfirmed: 'Order and rests from Paul’s description; confirm against a real Seconds Pro timer.',
    items: [
      { id: uid('it'), name: 'Rest', kind: 'rest', seconds: 15 },
      { id: uid('it'), name: 'Cardio', kind: 'work', seconds: 30, cue: 'Annie calls the cardio move.' },
      { id: uid('it'), name: 'Rest', kind: 'rest', seconds: 15 },
      { id: uid('it'), name: 'Run or Farmer Carry', kind: 'work', seconds: 90, cue: 'Run, or carry heavy dumbbells at your sides.' },
      { id: uid('it'), name: 'Recovery', kind: 'rest', seconds: 105 },
    ],
  };
}

/** What every card says: "2:30 rest between sets". */
export function plainRest(seconds = 150): Block {
  return {
    id: uid('blk'),
    name: 'Between sets',
    preset: 'plain-rest',
    items: [{ id: uid('it'), name: 'Rest between sets', kind: 'rest', seconds }],
  };
}

/** Paul: "All workouts end with a timed 1 minute plank, then moves directly to 14 directed stretches, at 30 seconds each." */
export function plankAndStretches(): Block {
  return {
    id: uid('blk'),
    name: 'Plank & stretch',
    preset: 'plank-stretch',
    unconfirmed: 'Stretch names and order are not in any source yet. Is there a rest before the plank?',
    items: [
      { id: uid('it'), name: 'Rest', kind: 'rest', seconds: 15 },
      { id: uid('it'), name: 'Plank', kind: 'work', seconds: 60, cue: 'Elbows under the shoulders, squeeze, hips level.' },
      ...Array.from({ length: 14 }, (_, i) => ({ id: uid('it'), name: `Stretch ${i + 1}`, kind: 'work' as const, seconds: 30, cue: 'Name needed from Annie.' })),
    ],
  };
}

// ── Builders ────────────────────────────────────────────────────────────

function sec(name: string, kind: SectionKind, rounds: number, ids: string[], label?: string): Section {
  return { id: uid('sec'), name, label, kind, rounds, moves: ids.map((exerciseId) => ({ id: uid('mv'), exerciseId })), after: null };
}

function workout(p: Partial<Workout> & Pick<Workout, 'title' | 'sections' | 'origin'>): Workout {
  return { id: uid('w'), focus: [], work: 45, rest: 15, closing: null, updatedAt: new Date().toISOString(), publishedVersion: 0, dirty: true, revision: 0, ...p };
}

/** Card copies are faithful to the card: 45/15, 2:30 rest between sets, no closing block. */
function fromCard(title: string, focus: Workout['focus'], rounds: number[], sets: string[][], origin: string, coreLabel = 'Core finisher · on the floor'): Workout {
  const sections = sets.map((ids, i) => sec(`Set ${i + 1}`, 'circuit', rounds[i]!, ids, i === sets.length - 1 ? coreLabel : undefined));
  sections.slice(0, -1).forEach((s) => (s.after = plainRest(150)));
  return workout({ title, kicker: 'Strength circuit', focus, sections, origin });
}

export interface CircuitEntry {
  key: string;
  number?: string;
  title: string;
  shape: string;
  date?: string;
  build: () => Workout;
}

/** Annie's numbered circuit library, as far as the sources show it. Only #01 and #02 carry numbers in their file names. */
export const CIRCUITS: CircuitEntry[] = [
  {
    key: 'c01', number: '01', title: 'Back, Biceps & Legs', shape: '4 sets × 4 · 2× through',
    build: () => fromCard('Back, Biceps & Legs', ['Back', 'Biceps', 'Legs'], [2, 2, 2, 2], [
      ['curtsy-lunge', 'reverse-grip-bent-over-row', 'curl', 'kettlebell-swing'],
      ['split-squat', 'bent-over-row', 'reverse-lunge-hammer-curl', 'lunge-stance-single-arm-row'],
      ['deadlift', '21-curls', 'bent-over-reverse-fly', 'plank-row'],
      ['push-up-to-superman', 'bicycle-crunch', 'straight-arm-opposite-leg-cross-raise', 'v-sit-biceps-hold'],
    ], 'Copied from circuit #01'),
  },
  {
    key: 'c02', number: '02', title: 'Chest, Shoulders & Legs', shape: '4 sets × 4 · 2× through',
    build: () => fromCard('Chest, Shoulders & Legs', ['Chest', 'Shoulders', 'Legs'], [2, 2, 2, 2], [
      ['dumbbell-floor-press', 'goblet-squat', 'dumbbell-overhead-press', 'reverse-lunge'],
      ['dumbbell-floor-fly', 'split-squat', 'lateral-raise', 'romanian-deadlift'],
      ['push-up', 'sumo-squat', 'arnold-press', 'thruster'],
      ['plank-shoulder-taps', 'prone-cobra', 'russian-twist', 'hollow-body-hold'],
    ], 'Copied from circuit #02'),
  },
  {
    key: 'lbtg', title: 'Lower Back, Triceps & Glutes', date: 'Nov 2026', shape: '4 sets × 4 · 2× through',
    build: () => fromCard('Lower Back, Triceps & Glutes', ['Back', 'Triceps', 'Glutes'], [2, 2, 2, 2], [
      ['sumo-squat', 'bent-over-row', 'overhead-press-to-triceps-extension', 'gorilla-row'],
      ['deadlift', 'triceps-kickback', 'curtsy-lunge', 'good-morning'],
      ['reverse-lunge', 'glute-bridge-skull-crusher', 'glute-bridge-hip-taps', 'triceps-push-up'],
      ['bird-dog-crunch', 'push-up-to-superman', 'dead-bug', 'forearm-plank-hold'],
    ], 'Copied from Lower Back, Triceps & Glutes (Nov 2026)', 'Core & low-back finisher · on the floor'),
  },
  {
    key: 'ubsl', title: 'Upper Back, Shoulders & Legs', date: 'Nov 2026', shape: '4 sets × 4 · 2× through',
    build: () => fromCard('Upper Back, Shoulders & Legs', ['Back', 'Shoulders', 'Legs'], [2, 2, 2, 2], [
      ['kettlebell-high-pull', 'dumbbell-overhead-press', 'goblet-squat', 'reverse-lunge'],
      ['wide-row', 'lateral-raise', 'romanian-deadlift', 'front-raise'],
      ['plank-row', 'arnold-press', 'sumo-squat', 'bent-over-reverse-fly'],
      ['kneeling-wood-chops', 'tripods', 'bird-dog', 'forearm-plank-hold'],
    ], 'Copied from Upper Back, Shoulders & Legs (Nov 2026)'),
  },
  {
    key: 'ubbq', title: 'Upper Back, Biceps & Quads 3×3', shape: '4 sets × 3 · 3× through, core 2×',
    build: () => fromCard('Upper Back, Biceps & Quads 3×3', ['Back', 'Biceps', 'Legs'], [3, 3, 3, 2], [
      ['goblet-squat', 'bent-over-row', 'curl'],
      ['reverse-lunge', 'gorilla-row', 'wide-curl'],
      ['split-squat', 'bent-over-reverse-fly', 'alternating-cross-body-curl'],
      ['wall-sit-biceps-hold', 'glute-bridge-straight-arm-pullover', 'forearm-plank-hold'],
    ], 'Copied from Upper Back, Biceps & Quads 3×3'),
  },
];

/** Format A / B from Paul's questionnaire: class transition between sets, plank & stretch at the end. Moves left for Annie to add. */
export function formatA(): Workout {
  const sections = [1, 2, 3, 4].map((i) => sec(`Set ${i}`, 'circuit', 2, [], i === 4 ? 'Core finisher · on the floor' : undefined));
  sections.slice(0, -1).forEach((s) => (s.after = classTransition()));
  return workout({ title: 'Format A', kicker: 'Strength circuit', sections, closing: plankAndStretches(), origin: 'Started from Format A (4 × 4, 2× through)' });
}
export function formatB(): Workout {
  const sections = [1, 2, 3, 4].map((i) => sec(`Set ${i}`, 'circuit', i === 4 ? 2 : 3, [], i === 4 ? 'Core finisher · on the floor' : undefined));
  sections.slice(0, -1).forEach((s) => (s.after = classTransition()));
  return workout({ title: 'Format B', kicker: 'Strength circuit', sections, closing: plankAndStretches(), origin: 'Started from Format B (4 × 3, 3× through, core 2×)' });
}
export function blankWorkout(): Workout {
  return workout({ title: 'New workout', sections: [sec('Set 1', 'circuit', 2, [])], origin: 'Started blank' });
}
export function newSection(index: number): Section {
  return sec(`Set ${index + 1}`, 'circuit', 2, []);
}
