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
// TRX, Med Ball, Bike, Battle Rope and Jump Rope: from Annie's Friday Circuit station cards (Dec 11 2026).
export const Equipment = z.enum(['Dumbbells', 'Kettlebell', 'Bench', 'Mat', 'Bodyweight', 'Wall', 'TRX', 'Med Ball', 'Bike', 'Battle Rope', 'Jump Rope']);
/** Annie's categories, in the order of her spreadsheet's "By Category" sheet. The bank's and picker's main filter. */
export const CATEGORIES = ['Squat', 'Lunge', 'Hinge', 'Glutes', 'Chest', 'Shoulders', 'Back', 'Biceps', 'Triceps', 'Combo', 'Core', 'Cardio'] as const;
export const Category = z.enum(CATEGORIES);
/** How a one-sided move is handled. Taken from the card labels. */
export const Sides = z.enum(['alternating', 'switch-each-round', 'switch-midway']);
/** One point on the 120 × 112 drawing grid. */
const Pt = z.tuple([z.number().min(-20).max(140), z.number().min(-20).max(140)]);
/** Joints a picture can name (docs/art-style.md §Coordinates). Suffix 2 = the far (side view) or sage (front view) limb. */
export const ART_JOINTS = ['hd', 'sh', 'hip', 'el', 'ha', 'kn', 'ft', 'to', 'el2', 'ha2', 'kn2', 'ft2', 'to2'] as const;
export const ArtJoint = z.enum(ART_JOINTS);
/** "ft" = touches the floor; "hip@bench" = rests on the bench pad; "sh@wall" = against the wall. */
const Contact = z.string().regex(/^(hd|sh|hip|el|ha|kn|ft|to|el2|ha2|kn2|ft2|to2)(@(floor|bench|wall))?$/, 'Contact is a joint, optionally @floor, @bench or @wall');
/** One keyframe of a picture: where each joint is. Far limbs and toes may be left out (see the style guide). */
export const ArtKey = z.object({
  /** Short name shown on review sheets: "Start", "Bottom", "Step back". */
  label: text(40),
  sh: Pt, hip: Pt, el: Pt, ha: Pt, kn: Pt, ft: Pt,
  el2: Pt.optional(), ha2: Pt.optional(), kn2: Pt.optional(), ft2: Pt.optional(),
  /** Head center. Default: straight on from the torso. */
  hd: Pt.optional(),
  /** Toe tips. Default: flat on the floor when the ankle is down, otherwise a relaxed ankle. */
  to: Pt.optional(), to2: Pt.optional(),
  /** Passed through without a pause (a lunge's lifted foot on the way back). */
  pass: z.boolean().optional(),
  /** Overrides the picture's contacts for this keyframe ([] when in the air). */
  contacts: z.array(Contact).max(8).optional(),
  /** Bones drawn shorter in THIS keyframe because they point toward or away from the viewer (rare: face-on lunges, a fire hydrant's knee). */
  scale: z.partialRecord(z.enum(['torso', 'upperArm', 'forearm', 'thigh', 'shin', 'upperArm2', 'forearm2', 'thigh2', 'shin2']), z.number().min(0.4).max(1)).optional(),
}).refine((k) => !!k.el2 === !!k.ha2 && !!k.kn2 === !!k.ft2, 'Give el2 with ha2, and kn2 with ft2');
/** Equipment held by the figure. It's drawn at the joint it's attached to, every frame. */
export const ArtGear = z.object({
  /**
   * Dec 11 2026 (Annie's Friday Circuit cards): `medball` (a ball held in both hands), `trx` (a strap
   * from the hand up to `anchor`) and `rope` (a battle rope from the hand to `anchor` on the floor).
   */
  /** `legext`: a bench's leg-extension attachment (Paul, Dec 11 2026): a lever from `anchor` (the pivot at the bench end, by the knee) to a roller pad and a weight plate on the shins, at "ft". */
  item: z.enum(['dumbbell', 'kettlebell', 'medball', 'trx', 'rope', 'jumprope', 'legext']),
  /**
   * Med ball and jump rope, one per keyframe (Dec 11 2026, Luke: "the ball never leaves the hand").
   * Med ball: where the ball lies on its own in that keyframe (slammed onto the floor), or null = in the hands;
   * between keyframes it travels from the hands to that spot and back. Jump rope: the far point of the rope's
   * loop (over the head, under the feet); the rope runs from one hand through it to the other.
   */
  points: z.array(z.tuple([z.number(), z.number()]).nullable()).max(4).optional(),
  /** TRX, rope and leg extension only: the fixed point the strap or rope runs to, or the lever's pivot (the strap's anchor overhead, where the rope is tied down). */
  anchor: z.tuple([z.number(), z.number()]).optional(),
  /** The joint holding it: a hand, "hip"/"sh" for a weight resting on the hips or across the shoulders, or "ft" (the leg-extension pad on the shins). */
  at: z.enum(['ha', 'ha2', 'hip', 'sh', 'ft']),
  /** Degrees. A number, or one per keyframe. Dumbbell 0 = bar level; kettlebell 0 = hanging straight down. */
  angle: z.union([z.number(), z.array(z.number())]).optional(),
  /** Dumbbell only: "side" shows the whole bar (neutral grip seen from the side); "end" shows a plate face-on. */
  show: z.enum(['side', 'end']).optional(),
  /** Hand-held only: slide the item along the forearm, toward the elbow (+) or beyond the hand (−), at most 6: one end held in both hands. */
  along: z.number().min(-6).max(6).optional(),
  /** A small nudge from the joint, at most 3 units (e.g. the bell sitting on the hip crease). */
  offset: z.tuple([z.number(), z.number()]).optional(),
  /** Drawn behind the body (a far-side dumbbell in a side view). Default: in front for near joints, behind for far ones. */
  behind: z.boolean().optional(),
});
/** Fixed things in the scene. */
export const ArtProp = z.discriminatedUnion('item', [
  z.object({ item: z.literal('mat'), x1: z.number(), x2: z.number() }),
  z.object({ item: z.literal('bench'), x1: z.number(), x2: z.number(), incline: z.object({ at: z.enum(['left', 'right']), deg: z.number().min(10).max(90), length: z.number().min(10).max(50) }).optional() }),
  z.object({ item: z.literal('wall'), x: z.number() }),
  /** A stationary bike, side view, facing the way the figure faces; `x` = the crank's center (shared/art-style.ts → BIKE). */
  z.object({ item: z.literal('bike'), x: z.number(), facing: z.union([z.literal(1), z.literal(-1)]).optional() }),
]);
/**
 * A movement picture: shared/art/<exercise-id>.json. Keyframes are joint positions; the app
 * moves between them (docs/art-style.md). Version 2: 1–4 keyframes, side or front view.
 */
export const ArtData = z.object({
  exerciseId: Id,
  label: z.string(),
  /** What the picture shows, in plain words (shown to Annie on the Pictures page). */
  note: z.string(),
  view: z.enum(['side', 'front']).default('side'),
  /** Side view: 1 = the figure's front faces right. Front view: 1 = forest limbs on the viewer's left. */
  facing: z.union([z.literal(1), z.literal(-1)]).default(1),
  /** How the figure shows sides: both limbs together, one side (one-sided move), or one side of an alternating move. */
  sides: z.enum(['both', 'one', 'alternating']),
  /** Seconds per rep. */
  tempo: z.number().min(0.8).max(8).optional(),
  /** pingpong: 0 → 1 → … → last → … → 0. cycle: 0 → 1 → … → last → 0. */
  loop: z.enum(['pingpong', 'cycle']).default('pingpong'),
  /** The keyframe shown still (reduced motion, Studio lists): the most telling position. */
  still: z.number().int().min(0),
  /** Joints touching the floor (or "@bench") in every keyframe, unless a keyframe says otherwise. */
  contacts: z.array(Contact).max(8),
  gear: z.array(ArtGear).max(4).default([]),
  props: z.array(ArtProp).max(4).default([]),
  /** A tiny caption drawn under the figure for what a pose can't show, e.g. "palms up". Use sparingly. */
  caption: text(24).optional(),
  /** Hands or feet that travel in a straight line between keyframes instead of swinging round the shoulder or hip (a foot sliding in along the floor). */
  straight: z.array(z.enum(['ha', 'ha2', 'ft', 'ft2'])).max(4).optional(),
  /** Limbs that only hold the body still while others work (a Russian twist's legs): drawn light (sage), behind the body. */
  light: z.array(z.enum(['arm', 'arm2', 'leg', 'leg2'])).max(4).optional(),
  /**
   * Near (forest) limbs drawn BEHIND the body, e.g. a curtsy lunge's leg crossing behind, face-on.
   * "back-leg" = whichever leg is stepping back at that moment (its foot is higher on the grid), for a
   * picture that shows both turns of an alternating curtsy.
   */
  behind: z.array(z.enum(['arm', 'leg', 'back-leg'])).max(2).optional(),
  /** Bones drawn shorter because they point at the viewer (foreshortened), as a fraction of normal. */
  foreshorten: z.partialRecord(z.enum(['torso', 'upperArm', 'forearm', 'thigh', 'shin', 'foot']), z.number().min(0.3).max(1)).optional(),
  keys: z.array(ArtKey).min(1).max(4),
  /** For Annie and the next artist: sources checked, and anything the picture can't fully show. */
  reviewNotes: z.string().optional(),
  /** Where the body positions were checked (ACE, NASM, ACSM, ExRx…). */
  references: z.array(z.string().max(120)).max(6).optional(),
  /**
   * Timer block items (between sets, closing) that show this picture, matched by the item's name,
   * e.g. ["Run"]. A picture just for a block item has an id starting "block-" (block-run.json).
   */
  blockItems: z.array(z.string().min(1).max(60)).max(6).optional(),
}).refine((a) => a.still < a.keys.length, 'still must be a keyframe index')
  .refine((a) => !a.exerciseId.startsWith('block-') || !!a.blockItems?.length, 'A block- picture must name its blockItems');
export type ArtDataIn = z.input<typeof ArtData>;
/** Annie's review of one picture. Stored on its exercise, or on its own for block-item pictures. */
export const ArtReview = z.object({
  /** pending = not decided (a note may still be saved); mine = "That's my version"; change = "Needs a change". */
  status: z.enum(['pending', 'mine', 'change']),
  note: text(300).optional(),
  at: IsoDateTime,
  /** The picture version this review is about (shared/art-registry.ts → artVersion). A redraw makes it pending again. */
  v: z.string().max(40).optional(),
});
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
  /**
   * A trainer's favorite (the star in the picker and in Exercises; Dec 2026). Kept with the move on the
   * server, so it's the same on every device. The bank is trainer-only and snapshots copy named fields,
   * so clients never see it. Missing = not a favorite.
   */
  favorite: z.boolean().optional(),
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
  artReview: ArtReview.optional(),
});

export const MoveRef = z.object({
  id: Id,
  exerciseId: Id,
  /**
   * An "or" choice (Luke, Dec 11 2026): a second move from the bank, done instead of the first if a
   * client prefers ("Bike or Run"). The timer shows both pictures with "or" between them and says
   * "Start bike. Or run." Same timing as the first.
   */
  or: Id.optional(),
  /** Per-move overrides, seconds. */
  work: Seconds.optional(),
  rest: Seconds.optional(),
  /** "Show animation in the timer" for this move in this workout. Missing = the exercise's default. */
  showArt: z.boolean().optional(),
  /**
   * An "Open in app" link (shared/claude-link.ts) named a move that isn't in the bank: the name it
   * gave. The builder shows "Not found, pick a move" until Annie picks one; it can't be sent until then.
   */
  missing: text(120).optional(),
});

export const BlockItem = z.object({
  id: Id,
  name: text(120),
  kind: z.enum(['work', 'rest']),
  seconds: Seconds,
  cue: text(500).optional(),
  /** Optional: a specific move from the bank (e.g. a Cardio pick such as Jumping Jacks). */
  exerciseId: Id.optional(),
  /** "That's halfway" in this block item (blocks have none otherwise). The closing plank (Paul, Dec 8 2026). */
  halfway: z.boolean().optional(),
});

/** A named, editable run of timed items: "Between sets", "Closing". */
export const Block = z.object({
  id: Id,
  name: text(120),
  /** Preset that produced it, for the picker label. */
  preset: z.enum(['class-transition', 'plain-rest', 'plank-stretch', 'warm-up', 'custom']).optional(),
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

/** A workout can have at most this many sets (Add a set stops there). */
export const MAX_SETS = 30;

export const Workout = z.object({
  id: Id,
  title: text(200),
  /** "Strength circuit" */
  kicker: text(120).optional(),
  focus: z.array(Group).max(10),
  work: Seconds,
  rest: Seconds,
  /** Runs first, right after the "Get ready" lead-in (Dec 8 2026). Missing (older workouts) = none. */
  warmup: Block.nullable().optional(),
  sections: z.array(Section).max(MAX_SETS),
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

/**
 * The trainer's own template (builder → ⋯ → Save as my template; Build → Your templates; Dec 2026).
 * The workout's structure only: its sets and moves, times, warm-up and stretches. Never a day or who
 * it goes to (a workout holds neither), and no draft state. Starting from it makes a new draft with new
 * ids, so changing or deleting a template never touches a draft or a sent workout made from it.
 */
export const MyTemplate = z.object({
  id: Id,
  /** Shown on its tile, and the new draft's title. Defaults to the workout's title. */
  name: z.string().trim().min(1).max(120),
  workout: z.object({
    kicker: text(120).optional(),
    focus: z.array(Group).max(10),
    work: Seconds,
    rest: Seconds,
    warmup: Block.nullable().optional(),
    sections: z.array(Section).min(1).max(MAX_SETS),
    closing: Block.nullable(),
    /** The built-in template it was built from (Past workouts filter by it), if any. */
    template: TemplateId.optional(),
  }),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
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
  /** An "or" move's second choice ("Bike or Run": the run). `name` and `cue` already say both. */
  orExerciseId: z.string().optional(),
  /** "Switch sides at 0:22" etc. */
  sideNote: z.string().optional(),
  /** Part of a between-sets / between-rounds / closing block. */
  block: z.string().optional(),
  /** Part of the workout's warm-up (it opens with "Starting warm-up in ten seconds."). */
  warmup: z.boolean().optional(),
  /** A block item that still gets "That's halfway" (the closing plank). */
  halfway: z.boolean().optional(),
  /** Station sections: "Station 5 of 13". */
  station: z.number().int().min(1).optional(),
  stations: z.number().int().min(1).optional(),
  /** e.g. "Lightning round". */
  roundLabel: z.string().optional(),
  /** The move's picture shows in the timer (resolved when compiled, frozen in the snapshot). */
  showArt: z.boolean().optional(),
});

export const Audience = z.discriminatedUnion('type', [
  /**
   * A class workout. `classIds`: the classes it's for (Settings → Admin → Classes; Dec 9 2026). Left
   * out: every class (and every workout sent before classes existed).
   */
  z.object({ type: z.literal('class'), classIds: z.array(Id).min(1).max(12).optional() }),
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
      /** Its muscle groups, for the monogram when it has no picture (so clients never need the bank). */
      groups: z.array(Group).optional(),
      /** What the move needs, for the timer's "Up next — grab your weights" line (Dec 8 2026; older snapshots have none). */
      equipment: z.array(Equipment).optional(),
      /** Any one of `equipment` works ("Dumbbell / Bodyweight"). */
      equipmentEither: z.boolean().optional(),
      easier: z.string().optional(),
      harder: z.string().optional(),
      /** An "or" move: `name` says both ("Bike or Run"); the second choice's own details are here. */
      or: z.object({
        exerciseId: z.string(),
        name: z.string(),
        cue: z.string(),
        focus: z.string(),
        demoUrl: z.string().optional(),
        video: z.object({ url: z.string(), contentType: z.string() }).optional(),
        showArt: z.boolean().optional(),
        groups: z.array(Group).optional(),
        easier: z.string().optional(),
        harder: z.string().optional(),
      }).optional(),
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
  /** For a class workout sent to some classes: their names, for the client's label ("6 am class"). */
  classNames: z.array(z.string()).optional(),
  /** For a class workout: the earliest start time of its classes ("06:00"), so the same day's class workouts list in class order. */
  classTime: z.string().max(5).optional(),
  snapshot: Snapshot,
  /** Set when Annie moved it to another day (Schedule → Move): the day it was first published for. */
  movedFrom: IsoDate.optional(),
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
  /** A trainer, listed with the clients so they can be put in a class (Luke, Dec 10 2026). Managed in Settings → Admin → Trainers. */
  trainer: z.boolean().optional(),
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
  /** The person's session epoch when it started; "Sign out of all devices" moves theirs on. Missing = 0. */
  epoch: z.number().int().min(0).optional(),
});

export const Role = z.enum(['trainer', 'client']);

export const Viewer = z.discriminatedUnion('role', [
  z.object({ role: z.literal('trainer'), name: z.string().optional() }),
  z.object({ role: z.literal('client'), clientId: Id, name: z.string().optional() }),
]);

// ── Settings (Studio → Settings → Admin). One stored document; every field optional when read, so
// an older document (or none) still loads, with the defaults filled in (server/settings.ts). ──

/** Which exercise pictures clients (and the class TV) see. docs/open-decisions.md → A6. */
export const ArtVisibility = z.enum(['all-except-changes-requested', 'approved-only']);
export const CountdownChoice = z.union([z.literal(3), z.literal(5), z.literal(10)]);
export const CountdownStyle = z.enum(['beeps', 'voice']);

/** "06:15" */
export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** One of Annie's classes (Settings → Admin → Classes). */
export const ClassGroup = z.object({
  id: Id,
  /** "6 am class" */
  name: z.string().trim().min(1).max(40),
  /** When it starts, for display ("6:00 AM"). */
  time: ClockTime.nullable(),
  /** The clients in it (a person can be in more than one class). */
  memberIds: z.array(Id).max(500),
});

export const AppSettings = z.object({
  /**
   * The pre-launch safety switch. Off: only trainers get sign-in codes; invites are made and copied
   * as links but not emailed; clients can't change their email. Off by default in production.
   */
  emailToClients: z.boolean(),
  artVisibility: ArtVisibility,
  /**
   * The days the class meets (0 = Sunday … 6 = Saturday) and an optional time ("06:15"), for display
   * only: Schedule flags class days that have no class workout yet. Empty until a trainer sets it.
   */
  classSchedule: z.object({ days: z.array(z.number().int().min(0).max(6)).max(7), time: ClockTime.nullable() }),
  /**
   * Annie's classes (Dec 9 2026: a 6 am and a 7 am class), each with its own name, time and people.
   * They meet on the class days above. Left out: not set up yet, so there's one class and every
   * client is in it (as before). Once set, a client sees a class workout only if they're in one of
   * its classes; a person can be in several, or none (then only their own workouts).
   */
  classes: z.array(ClassGroup).max(12).refine((l) => new Set(l.map((c) => c.id)).size === l.length, 'Two classes have the same id.').optional(),
  /**
   * Who sees a class workout (Luke, Dec 10 2026; Annie's call, docs/open-decisions.md #19). "everyone"
   * (the default): every client sees every class's workouts and goes to whichever they like; the
   * people ticked in each class are kept but not used. "their-classes": only the people in its classes,
   * as above. Workouts sent to one person stay theirs alone either way.
   */
  classWorkouts: z.enum(['everyone', 'their-classes']),
  /** "Clients can see upcoming workouts": off (as before), or their own for the rest of this week. */
  clientsSeeUpcoming: z.enum(['off', 'this-week']),
  /** "Contact Annie" in clients' Settings (shown only while email to clients is on). */
  contactEmail: z.email().max(254).nullable(),
  /** New blank workouts start with these (templates keep shared/template-defaults.ts). */
  workoutDefaults: z.object({ work: Seconds, rest: Seconds }),
  /** Every new workout's warm-up (Settings → Admin → Warm-up & stretches; Dec 8 2026). */
  warmup: Block,
  /** Put the warm-up on new Friday Circuits too (off: they don't warm up on Fridays). */
  warmupOnFriday: z.boolean(),
  /** The stretches that end every new workout (the 4x2 and 3x3 put the plank before them). */
  stretches: Block,
  /** The countdown on a device that hasn't chosen its own (Settings → Timer on that device). */
  timerDefaults: z.object({ countdownSeconds: CountdownChoice, countdownStyle: CountdownStyle }),
});
/** What is stored: any subset (a missing field means "the default"). */
export const StoredAppSettings = AppSettings.partial().extend({ updatedAt: IsoDateTime.optional(), updatedBy: z.string().max(120).optional() });
/** A trainer's change: any subset of the fields. */
export const AppSettingsPatch = AppSettings.partial().strict();

/** What every signed-in person's app needs from the settings (nothing else is sent to clients). */
export const ClientAppSettings = z.object({
  artVisibility: ArtVisibility,
  /** null while email to clients is off (the surprise), or none is set. */
  contactEmail: z.string().nullable(),
  timerDefaults: AppSettings.shape.timerDefaults,
});
