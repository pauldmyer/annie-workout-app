import { z } from 'zod';

// The data model as zod schemas, shared by the app and the API (docs/product-spec.md §Data model).
// The server parses every document it reads from Redis and every body it receives with these.
// Types are inferred in ./types.ts, so there is one definition of each shape.

export const Id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Invalid id');
/** A calendar day, YYYY-MM-DD. */
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
export const IsoDateTime = z.iso.datetime({ offset: true });
/** Seconds for any interval. One hour is far above anything Annie programs. */
export const Seconds = z.number().int().min(0).max(3600);
const text = (max: number) => z.string().max(max);

export const Group = z.enum(['Legs', 'Glutes', 'Back', 'Biceps', 'Triceps', 'Chest', 'Shoulders', 'Core', 'Cardio', 'Stretch']);
export const Equipment = z.enum(['Dumbbells', 'Kettlebell', 'Bench', 'Mat', 'Bodyweight', 'Wall']);
/** Annie's categories, in the order of her spreadsheet's "By Category" sheet. The bank's and picker's main filter. */
export const CATEGORIES = ['Squat', 'Lunge', 'Hinge', 'Glutes', 'Chest', 'Shoulders', 'Back', 'Biceps', 'Triceps', 'Combo', 'Core', 'Cardio'] as const;
export const Category = z.enum(CATEGORIES);
/** How a one-sided move is handled. Taken from the card labels. */
export const Sides = z.enum(['alternating', 'switch-each-round', 'switch-midway']);
/** One point on the 120 × 112 drawing grid. */
const Pt = z.tuple([z.number().min(-20).max(140), z.number().min(-20).max(140)]);
/** One frame of a movement picture: side view, near limbs + optional far limbs, dumbbells. */
export const ArtPose = z.object({
  sh: Pt, hip: Pt, el: Pt, ha: Pt, kn: Pt, ft: Pt,
  el2: Pt.optional(), ha2: Pt.optional(), kn2: Pt.optional(), ft2: Pt.optional(),
  db: z.array(Pt).max(4).optional(),
  dbAngle: z.number().optional(),
  floor: z.boolean().optional(),
  kb: Pt.optional(),
});
/** A movement picture: shared/art/<exercise-id>.json, start → end. */
export const ArtData = z.object({ exerciseId: Id, label: z.string(), note: z.string(), start: ArtPose, end: ArtPose });
export const SectionKind = z.enum(['circuit', 'straight', 'once']);
export const TemplateId = z.enum(['4x2', '3x3', 'friday', 'blank']);

export const Exercise = z.object({
  id: Id,
  /** Annie's own name, exactly as on her cards. */
  name: text(120).min(1),
  aliases: z.array(text(120)).max(20),
  groups: z.array(Group).max(10),
  /** The small label under the name on Annie's cards, e.g. "Legs · posterior chain". */
  focus: text(200),
  equipment: z.array(Equipment).max(10),
  /** "Dumbbell / Bodyweight" on the sheet: any one of `equipment` works. Otherwise all are needed ("Dumbbell + Bench"). */
  equipmentEither: z.boolean().optional(),
  /** Annie's category (spreadsheet column "Category"). */
  category: Category.optional(),
  /** Spreadsheet "Primary Muscle Group" and "Secondary", as she wrote them. Searchable. */
  primaryMuscle: text(80).optional(),
  secondaryMuscles: z.array(text(80)).max(10).optional(),
  cue: text(500),
  easier: text(300).optional(),
  harder: text(300).optional(),
  /** Optional HTTPS form-demo link. */
  demoUrl: z.url({ protocol: /^https$/ }).max(500).optional(),
  sides: Sides.optional(),
  /** "switch at 22s" on the card. */
  switchNote: text(120).optional(),
  /** Where this entry came from, for Annie's review. */
  source: text(300),
  /** Created by Annie in the app (vs. imported from her materials). */
  custom: z.boolean().optional(),
  /** Created inline for one workout without saving to the bank (hidden from bank and picker). */
  oneOff: z.boolean().optional(),
  /** "Show this picture in workouts": the default new workouts inherit. Missing = on. */
  showArt: z.boolean().optional(),
  /** How the voice says the name: "Start <spoken>." e.g. "goblet squat". */
  spoken: text(120).optional(),
  /** Shown as a tag in the bank, e.g. "On a card, not in the spreadsheet". */
  flag: text(120).optional(),
  /** Annie's own form video (uploaded from her phone). Replacing it never deletes the old file. */
  video: z.object({
    url: z.url({ protocol: /^https?$/ }).max(1000),
    contentType: z.enum(['video/mp4', 'video/quicktime']),
    sizeBytes: z.number().int().min(1),
    durationSec: z.number().min(0).max(36000).optional(),
    uploadedAt: IsoDateTime,
  }).optional(),
  /** Annie's review of this move's picture (shared/art/<id>.json), if it has one. */
  artReview: z.object({ status: z.enum(['mine', 'change']), note: text(300).optional(), at: IsoDateTime }).optional(),
});

export const MoveRef = z.object({
  id: Id,
  exerciseId: Id,
  /** Per-move overrides, seconds. */
  work: Seconds.optional(),
  rest: Seconds.optional(),
  /** "Show animation in the timer" for this move in this workout. Missing = the exercise's default. */
  showArt: z.boolean().optional(),
});

export const BlockItem = z.object({
  id: Id,
  name: text(120),
  kind: z.enum(['work', 'rest']),
  seconds: Seconds,
  cue: text(500).optional(),
  /** Optional: a specific move from the bank (e.g. a Cardio pick such as Jumping Jacks). */
  exerciseId: Id.optional(),
});

/** A named, editable run of timed items: "Between sets", "Closing". */
export const Block = z.object({
  id: Id,
  name: text(120),
  /** Preset that produced it, for the picker label. */
  preset: z.enum(['class-transition', 'plain-rest', 'plank-stretch', 'custom']).optional(),
  items: z.array(BlockItem).max(100),
  /** Shown to Annie until the details are confirmed from a real timer. */
  unconfirmed: text(500).optional(),
});

export const Section = z.object({
  id: Id,
  name: text(120),
  /** "Core finisher · on the floor" */
  label: text(200).optional(),
  kind: SectionKind,
  rounds: z.number().int().min(1).max(20),
  work: Seconds.optional(),
  rest: Seconds.optional(),
  moves: z.array(MoveRef).max(50),
  /** What runs after this section, before the next one. Null = the section's normal rest. */
  after: Block.nullable(),
  /**
   * Different timing per round (the Friday Circuit), one entry per round. For round r it sits
   * between the move's own override and the section's: move → round → section → workout.
   */
  roundTiming: z.array(z.object({ work: Seconds, rest: Seconds, label: text(60).optional() })).max(20).optional(),
  /** Circuit only: runs after every round except the last, replacing that round's last rest. */
  betweenRounds: Block.nullable().optional(),
  /** Say "Station" and "Round" (the Friday Circuit) instead of numbered moves. */
  stations: z.boolean().optional(),
  /** How many moves the template builds this set for. A hint in the builder; any number works. */
  slots: z.number().int().min(0).max(50).optional(),
  /** Shown to Annie until confirmed, e.g. "3 or 4 core exercises?". */
  unconfirmed: text(300).optional(),
});

export const Workout = z.object({
  id: Id,
  title: text(200),
  /** "Strength circuit" */
  kicker: text(120).optional(),
  focus: z.array(Group).max(10),
  work: Seconds,
  rest: Seconds,
  sections: z.array(Section).max(30),
  closing: Block.nullable(),
  /** Where this draft started. */
  origin: text(300),
  updatedAt: IsoDateTime,
  /** Last published version number, 0 if never. Set by the server. */
  publishedVersion: z.number().int().min(0),
  /** True when the draft has changes since the last publish. Set by the server. */
  dirty: z.boolean(),
  isTemplate: z.boolean().optional(),
  /** Which template it started from (Past workouts can filter by it). */
  template: TemplateId.optional(),
  /** Compare-and-set counter for draft saves. Each accepted save adds one. */
  revision: z.number().int().min(0),
});

/** One second-by-second step of the compiled timer program. */
export const Step = z.object({
  kind: z.enum(['work', 'rest']),
  name: z.string(),
  cue: z.string(),
  seconds: Seconds,
  /** 0-based section index, or -1 for closing. */
  section: z.number().int().min(-1),
  sectionName: z.string(),
  round: z.number().int().min(1),
  rounds: z.number().int().min(1),
  exerciseId: z.string().optional(),
  /** "Switch sides at 0:22" etc. */
  sideNote: z.string().optional(),
  /** Part of a between-sets / between-rounds / closing block. */
  block: z.string().optional(),
  /** Station sections: "Station 5 of 13". */
  station: z.number().int().min(1).optional(),
  stations: z.number().int().min(1).optional(),
  /** e.g. "Lightning round". */
  roundLabel: z.string().optional(),
  /** The move's picture shows in the timer (resolved when compiled, frozen in the snapshot). */
  showArt: z.boolean().optional(),
});

export const Audience = z.discriminatedUnion('type', [
  z.object({ type: z.literal('class') }),
  z.object({ type: z.literal('person'), clientId: Id }),
]);

export const Snapshot = z.object({
  title: z.string(),
  template: TemplateId.optional(),
  kicker: z.string().optional(),
  focus: z.array(Group),
  equipment: z.array(Equipment),
  totalSeconds: z.number().int().min(0),
  sections: z.array(z.object({
    name: z.string(),
    label: z.string().optional(),
    kind: SectionKind,
    rounds: z.number().int().min(1),
    stations: z.boolean().optional(),
    moves: z.array(z.object({
      name: z.string(),
      cue: z.string(),
      focus: z.string(),
      exerciseId: z.string(),
      demoUrl: z.string().optional(),
      /** Annie's own form video, frozen at publish time. */
      video: z.object({ url: z.string(), contentType: z.string() }).optional(),
      /** Whether this move's picture shows (frozen at publish time). */
      showArt: z.boolean().optional(),
      easier: z.string().optional(),
      harder: z.string().optional(),
    })),
  })),
  steps: z.array(Step),
});

/** What a client is allowed to receive about a publication (no draft id, no idempotency key). */
export const PublicPublication = z.object({
  id: Id,
  version: z.number().int().min(1),
  audience: Audience,
  /** Intended day, YYYY-MM-DD. */
  date: IsoDate,
  note: text(500).optional(),
  /** For dates only known roughly, e.g. "mid-October 2026" (the seeded card workouts). */
  dateNote: text(80).optional(),
  publishedAt: IsoDateTime,
  status: z.enum(['live', 'unpublished']),
  snapshot: Snapshot,
});

/** Immutable once created. A running session holds a reference to exactly one of these. */
export const Publication = PublicPublication.extend({
  workoutId: Id,
  idempotencyKey: z.string(),
  /** The workout as it was published, so "Edit a copy" can rebuild it. Trainer only. */
  source: Workout.optional(),
  /** Set on "Publish again": the publication this one repeats. */
  repeatOf: Id.optional(),
});

/** Annie's roster view of one person. */
export const Client = z.object({
  id: Id,
  name: text(120),
  email: z.email(),
  status: z.enum(['joined', 'invited', 'expired']),
  /** Invite expiry, ISO date, for invited/expired. */
  inviteExpires: z.string().optional(),
  inMainClass: z.boolean(),
});

/** One-use, tied to one email, expires after 7 days. Stored under the hash of its token. */
export const Invite = z.object({
  userId: Id,
  email: z.email(),
  name: text(120),
  createdAt: IsoDateTime,
  expiresAt: IsoDateTime,
  usedAt: IsoDateTime.optional(),
});

/** A signed-in device. Stored under the hash of its cookie value. */
export const Session = z.object({
  userId: Id,
  createdAt: IsoDateTime,
  refreshedAt: IsoDateTime,
});

export const Role = z.enum(['trainer', 'client']);

export const Viewer = z.discriminatedUnion('role', [
  z.object({ role: z.literal('trainer'), name: z.string().optional() }),
  z.object({ role: z.literal('client'), clientId: Id, name: z.string().optional() }),
]);
