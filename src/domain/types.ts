// Core domain model. Shared by Studio, Today and the timer.
// Production keeps these as zod schemas in a shared/ folder (see docs/HANDOFF.md).

export type Group =
  | 'Legs'
  | 'Glutes'
  | 'Back'
  | 'Biceps'
  | 'Triceps'
  | 'Chest'
  | 'Shoulders'
  | 'Core'
  | 'Cardio'
  | 'Stretch';

export type Equipment = 'Dumbbells' | 'Kettlebell' | 'Mat' | 'Bodyweight' | 'Wall';

/** How a one-sided move is handled. Taken from the card labels. */
export type Sides = 'alternating' | 'switch-each-round' | 'switch-midway';

export interface Exercise {
  id: string;
  /** Annie's own name, exactly as on her cards. */
  name: string;
  aliases: string[];
  groups: Group[];
  /** The small label under the name on Annie's cards, e.g. "Legs · posterior chain". */
  focus: string;
  equipment: Equipment[];
  cue: string;
  easier?: string;
  harder?: string;
  /** Optional HTTPS form-demo link. */
  demoUrl?: string;
  sides?: Sides;
  /** "switch at 22s" on the card. */
  switchNote?: string;
  /** Where this entry came from, for Annie's review. */
  source: string;
  /** Created by Annie in the app (vs. imported from her materials). */
  custom?: boolean;
  /** Created inline for one workout without saving to the bank (hidden from bank and picker). */
  oneOff?: boolean;
  /** Has an approved movement illustration concept. */
  art?: ArtId;
}

export type ArtId = 'goblet-squat' | 'bent-over-row' | 'reverse-lunge' | 'plank-row' | 'overhead-press' | 'glute-bridge';

export type SectionKind = 'circuit' | 'straight' | 'once';

export interface MoveRef {
  id: string;
  exerciseId: string;
  /** Per-move overrides, seconds. */
  work?: number;
  rest?: number;
}

/** A named, editable run of timed items: "Between sets", "Closing". */
export interface Block {
  id: string;
  name: string;
  /** Preset that produced it, for the picker label. */
  preset?: 'class-transition' | 'plain-rest' | 'plank-stretch' | 'custom';
  items: BlockItem[];
  /** Shown to Annie until the details are confirmed from a real timer. */
  unconfirmed?: string;
}

export interface BlockItem {
  id: string;
  name: string;
  kind: 'work' | 'rest';
  seconds: number;
  cue?: string;
}

export interface Section {
  id: string;
  name: string;
  /** "Core finisher · on the floor" */
  label?: string;
  kind: SectionKind;
  rounds: number;
  work?: number;
  rest?: number;
  moves: MoveRef[];
  /** What runs after this section, before the next one. Null = the section's normal rest. */
  after: Block | null;
}

export interface Workout {
  id: string;
  title: string;
  /** "Strength circuit" */
  kicker?: string;
  focus: Group[];
  work: number;
  rest: number;
  sections: Section[];
  closing: Block | null;
  /** Where this draft started. */
  origin: string;
  updatedAt: string;
  /** Last published version number, 0 if never. */
  publishedVersion: number;
  /** True when the draft has changes since the last publish. */
  dirty: boolean;
  isTemplate?: boolean;
}

/** One second-by-second step of the compiled timer program. */
export interface Step {
  kind: 'work' | 'rest';
  name: string;
  cue: string;
  seconds: number;
  /** 0-based section index, or -1 for closing. */
  section: number;
  sectionName: string;
  round: number;
  rounds: number;
  exerciseId?: string;
  /** "Switch sides at 0:22" etc. */
  sideNote?: string;
  /** Part of a between-sets / closing block. */
  block?: string;
}

export type Audience = { type: 'class' } | { type: 'person'; clientId: string };

/** Immutable once created. A running session holds a reference to exactly one of these. */
export interface Publication {
  id: string;
  workoutId: string;
  version: number;
  audience: Audience;
  /** Intended day, YYYY-MM-DD. */
  date: string;
  note?: string;
  publishedAt: string;
  idempotencyKey: string;
  status: 'live' | 'unpublished';
  snapshot: {
    title: string;
    kicker?: string;
    focus: Group[];
    equipment: Equipment[];
    totalSeconds: number;
    sections: { name: string; label?: string; kind: SectionKind; rounds: number; moves: { name: string; cue: string; focus: string; exerciseId: string; demoUrl?: string; easier?: string; harder?: string }[] }[];
    steps: Step[];
  };
}

export interface Client {
  id: string;
  name: string;
  email: string;
  status: 'joined' | 'invited' | 'expired';
  /** Invite expiry, ISO date, for invited/expired. */
  inviteExpires?: string;
  inMainClass: boolean;
}

export type Viewer = { role: 'trainer' } | { role: 'client'; clientId: string };
