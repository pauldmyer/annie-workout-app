import { compile, total } from './compile';
import {
  BETWEEN_SETS, CLOSING_PLANK_AND_STRETCH, DEFAULT_REST_SECONDS, DEFAULT_WORK_SECONDS, EXAMPLES, FRIDAY_CIRCUIT, STRETCHES, TEMPLATES,
  type ItemDefault, type TemplateId,
} from './template-defaults';
import type { Block, Section, SectionKind, Workout } from './types';

let n = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ── Named, editable blocks (values from ./template-defaults.ts) ─────────────

const items = (list: ItemDefault[]) => list.map((it) => ({ id: uid('it'), ...it }));
const stretches = () => Array.from({ length: STRETCHES.count }, (_, i) => [
  ...(i > 0 && STRETCHES.restBetween > 0 ? [{ id: uid('it'), name: 'Rest', kind: 'rest' as const, seconds: STRETCHES.restBetween }] : []),
  { id: uid('it'), name: STRETCHES.nameFor(i + 1), kind: 'work' as const, seconds: STRETCHES.seconds, cue: STRETCHES.cue },
]).flat();

/** The between-set block of the 4x2 and 3x3 (Luke and Paul's call; pending Paul). */
export function classTransition(): Block {
  return { id: uid('blk'), name: BETWEEN_SETS.name, preset: 'class-transition', unconfirmed: BETWEEN_SETS.unconfirmed, items: items(BETWEEN_SETS.items) };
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

/** The 4x2 / 3x3 closing: plank, then the stretches (pending Paul). */
export function plankAndStretches(): Block {
  return {
    id: uid('blk'),
    name: CLOSING_PLANK_AND_STRETCH.name,
    preset: 'plank-stretch',
    unconfirmed: CLOSING_PLANK_AND_STRETCH.unconfirmed,
    items: [...items([CLOSING_PLANK_AND_STRETCH.plank]), ...stretches()],
  };
}

/** The Friday Circuit closing: stretches (plus a plank if Paul says so). */
export function stretchesOnly(): Block {
  return {
    id: uid('blk'),
    name: FRIDAY_CIRCUIT.closingName,
    preset: 'custom',
    unconfirmed: FRIDAY_CIRCUIT.closingUnconfirmed,
    items: [...(FRIDAY_CIRCUIT.closingPlank ? items([CLOSING_PLANK_AND_STRETCH.plank]) : []), ...stretches()],
  };
}

/** Run and break between Friday Circuit rounds (pending Paul). */
export function betweenRounds(): Block {
  const b = FRIDAY_CIRCUIT.betweenRounds;
  return { id: uid('blk'), name: b.name, preset: 'custom', unconfirmed: b.unconfirmed, items: items(b.items) };
}

// ── Builders ────────────────────────────────────────────────────────────

function sec(name: string, kind: SectionKind, rounds: number, ids: string[], label?: string): Section {
  return { id: uid('sec'), name, label, kind, rounds, moves: ids.map((exerciseId) => ({ id: uid('mv'), exerciseId })), after: null };
}

function workout(p: Partial<Workout> & Pick<Workout, 'title' | 'sections' | 'origin'>): Workout {
  return { id: uid('w'), focus: [], work: DEFAULT_WORK_SECONDS, rest: DEFAULT_REST_SECONDS, closing: null, updatedAt: new Date().toISOString(), publishedVersion: 0, dirty: true, revision: 0, ...p };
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

// ── Templates: 4x2, 3x3, Friday Circuit, Blank (layout and times in ./template-defaults.ts) ──

/** A template with empty sets, ready for Annie to add moves. */
export function blankFrom(id: TemplateId): Workout {
  const t = TEMPLATES[id];
  if (id === 'friday') {
    const f = FRIDAY_CIRCUIT;
    const circuit: Section = {
      ...sec('Circuit', 'circuit', f.rounds.length, []),
      stations: true,
      slots: f.stations,
      roundTiming: f.rounds.map((r) => ({ ...r })),
      betweenRounds: betweenRounds(),
    };
    return workout({ title: t.title, kicker: 'Friday Circuit', template: id, sections: [circuit], closing: stretchesOnly(), origin: `Started from the ${t.title} template` });
  }
  const sections = t.sets.map((st, i) => ({ ...sec(`Set ${i + 1}`, 'circuit', st.rounds, [], st.label), slots: st.moves || undefined }));
  if (t.betweenSets) sections.slice(0, -1).forEach((x) => (x.after = classTransition()));
  const closing = t.closing === 'plank-and-stretch' ? plankAndStretches() : t.closing === 'stretch' ? stretchesOnly() : null;
  return workout({
    title: id === 'blank' ? 'New workout' : t.title,
    kicker: id === 'blank' ? undefined : 'Strength circuit',
    template: id,
    sections,
    closing,
    origin: id === 'blank' ? 'Started blank' : `Started from the ${t.title} template`,
  });
}

/** A template filled with one of Annie's cards, where an example exists. */
export function exampleFrom(id: TemplateId): Workout | null {
  const ex = EXAMPLES[id];
  const card = ex && CIRCUITS.find((c) => c.key === ex.card);
  if (!ex || !card) return null;
  const shape = blankFrom(id);
  const w = card.build();
  w.template = id;
  w.origin = ex.note;
  w.sections.forEach((s, i) => {
    s.slots = shape.sections[i]?.slots;
    s.after = i < w.sections.length - 1 && TEMPLATES[id].betweenSets ? classTransition() : null;
  });
  const core = w.sections.at(-1);
  if (ex.coreFlag && core) core.unconfirmed = ex.coreFlag;
  w.closing = shape.closing;
  return w;
}

export const TEMPLATE_IDS: TemplateId[] = ['4x2', '3x3', 'friday', 'blank'];

/** @deprecated Kept only so the original engine/compile tests compile unchanged: the 4x2 blank. */
export const formatA = () => blankFrom('4x2');
/** @deprecated Kept only so the original engine/compile tests compile unchanged: the 3x3 blank. */
export const formatB = () => blankFrom('3x3');
export function blankWorkout(): Workout {
  return blankFrom('blank');
}
export function newSection(index: number): Section {
  return sec(`Set ${index + 1}`, 'circuit', 2, []);
}

/** A template's running time once its sets are filled to their move counts (for the Workouts home). */
export function templateSeconds(id: TemplateId): number {
  const w = blankFrom(id);
  w.sections.forEach((s, i) => { s.moves = Array.from({ length: s.slots ?? 0 }, (_, k) => ({ id: `m${i}-${k}`, exerciseId: `slot-${i}-${k}` })); });
  return total(compile(w, new Map()));
}
