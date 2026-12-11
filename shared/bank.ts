import { z } from 'zod';
import imported from './bank-imported.json';
import { Exercise as ExerciseSchema } from './schema';
import type { Exercise } from './types';

// Annie's exercise bank, built only from her own materials:
//  - the five workout cards in her Nov/Dec 2026 newsletters (forwarded by Paul)
//  - the example set in Paul's questionnaire answers
// Names, focus labels and cues are copied from the cards. Equipment is inferred from
// the card's equipment line and the move, and is marked for Annie to check.
// Easier/harder are filled only where a card says so ("knees to scale").
// Nothing here comes from Setwise or the old Annie project.

const C01 = 'Card #01 Back, Biceps & Legs';
const C02 = 'Card #02 Chest, Shoulders & Legs';
const LBTG = 'Card: Lower Back, Triceps & Glutes (Nov 2026)';
const UBSL = 'Card: Upper Back, Shoulders & Legs (Nov 2026)';
const UBBQ = 'Card: Upper Back, Biceps & Quads 3×3';
const QN = "Paul's questionnaire (example set)";

/** The moves taken from Annie's five cards and Paul's example set. */
export const CARD_BANK: Exercise[] = [
  // ── Legs / glutes ──
  { id: 'curtsy-lunge', name: 'Curtsy Lunge', aliases: [], groups: ['Legs', 'Glutes'], focus: 'Legs · alternating', equipment: ['Dumbbells'], cue: 'Cross behind, drop straight down, drive up.', sides: 'alternating', source: `${C01}; ${LBTG}` },
  { id: 'kettlebell-swing', name: 'Kettlebell Swing', aliases: ['KB swing'], groups: ['Legs', 'Glutes'], focus: 'Legs · posterior chain', equipment: ['Kettlebell'], cue: 'Hinge at the hips, snap through the glutes.', source: C01 },
  { id: 'split-squat', name: 'Split Squat', aliases: [], groups: ['Legs'], focus: 'Legs · switch each round', equipment: ['Dumbbells'], cue: 'Rear foot planted, drop straight down.', sides: 'switch-each-round', source: `${C01}; ${C02}; ${UBBQ}` },
  { id: 'deadlift', name: 'Deadlift', aliases: [], groups: ['Legs', 'Back', 'Glutes'], focus: 'Legs · posterior chain', equipment: ['Dumbbells'], cue: 'Flat back, push the hips back, stand tall.', source: `${C01}; ${LBTG}` },
  { id: 'goblet-squat', name: 'Goblet Squat', aliases: [], groups: ['Legs'], focus: 'Legs', equipment: ['Dumbbells'], cue: 'DB at the chest, sit straight down, chest tall.', source: `${C02}; ${UBSL}; ${UBBQ}` },
  { id: 'reverse-lunge', name: 'Reverse Lunge', aliases: [], groups: ['Legs', 'Glutes'], focus: 'Legs · alternating', equipment: ['Dumbbells'], cue: 'Long step back, front knee over the toe.', sides: 'alternating', source: `${C02}; ${LBTG}; ${UBSL}; ${UBBQ}` },
  { id: 'romanian-deadlift', name: 'Romanian Deadlift', aliases: ['RDL'], groups: ['Legs', 'Glutes'], focus: 'Legs · hamstrings/glutes', equipment: ['Dumbbells'], cue: 'Soft knees, push the hips back, flat back.', source: `${C02}; ${UBSL}` },
  { id: 'sumo-squat', name: 'Sumo Squat', aliases: [], groups: ['Legs', 'Glutes'], focus: 'Legs', equipment: ['Dumbbells'], cue: 'Wide stance, toes out, knees pushed wide.', source: `${C02}; ${LBTG}; ${UBSL}` },
  { id: 'good-morning', name: 'Good Morning', aliases: [], groups: ['Back', 'Legs'], focus: 'Lower back + hamstrings', equipment: ['Dumbbells'], cue: 'DB on the shoulders, hinge back, flat back.', source: LBTG },
  { id: 'glute-bridge-hip-taps', name: 'Glute Bridge Hip Taps (wt on hip)', aliases: ['Glute bridge taps', 'Hip taps'], groups: ['Glutes'], focus: 'Glutes', equipment: ['Dumbbells', 'Mat'], cue: 'Hold the bridge, tap the hips down and drive back up.', source: LBTG },
  { id: 'narrow-squat', name: 'Narrow Squat', aliases: [], groups: ['Legs'], focus: 'Legs', equipment: ['Dumbbells'], cue: '', source: QN },
  { id: 'squat-curl', name: 'Squat - Curl', aliases: ['Squat curl', 'Squat to curl'], groups: ['Legs', 'Biceps'], focus: 'Legs + Biceps', equipment: ['Dumbbells'], cue: '', source: QN },

  // ── Combos ──
  { id: 'reverse-lunge-hammer-curl', name: 'Reverse Lunge + Hammer Curl', aliases: [], groups: ['Legs', 'Biceps'], focus: 'Legs + Biceps · alt', equipment: ['Dumbbells'], cue: 'Step back, curl as you drive up.', sides: 'alternating', source: C01 },
  { id: 'thruster', name: 'Squat to Press / Thruster', aliases: ['Thruster', 'Squat to press'], groups: ['Legs', 'Shoulders'], focus: 'Legs + Shoulders', equipment: ['Dumbbells'], cue: 'Squat, then drive the dumbbells overhead.', source: C02 },
  { id: 'wall-sit-biceps-hold', name: 'Wall-Sit Biceps Hold', aliases: ['Wall sit curl'], groups: ['Legs', 'Biceps'], focus: 'Quads + Biceps', equipment: ['Dumbbells', 'Wall'], cue: 'Hold a 90° wall sit while you curl.', source: UBBQ },

  // ── Back ──
  { id: 'reverse-grip-bent-over-row', name: 'Reverse-Grip Bent-Over Row', aliases: ['Underhand row'], groups: ['Back', 'Biceps'], focus: 'Back + Biceps', equipment: ['Dumbbells'], cue: 'Underhand grip, pull to the hip, squeeze.', source: C01 },
  { id: 'bent-over-row', name: 'Bent-Over Row', aliases: ['DB row'], groups: ['Back'], focus: 'Back', equipment: ['Dumbbells'], cue: 'Hinge to ~45°, pull to the hip, squeeze.', source: `${C01}; ${LBTG}; ${UBBQ}` },
  { id: 'lunge-stance-single-arm-row', name: 'Lunge-Stance Single-Arm Row', aliases: ['Staggered row'], groups: ['Back'], focus: 'Back · switch at 22s', equipment: ['Dumbbells'], cue: 'Staggered stance, row one arm, resist the twist.', sides: 'switch-midway', switchNote: 'switch at 22s', source: C01 },
  { id: 'bent-over-reverse-fly', name: 'Bent-Over Reverse Fly', aliases: ['Rear delt fly'], groups: ['Back', 'Shoulders'], focus: 'Rear delts / upper back', equipment: ['Dumbbells'], cue: 'Soft elbows, lead with the elbows, squeeze.', source: `${C01}; ${UBSL}; ${UBBQ}` },
  { id: 'plank-row', name: 'Plank Row', aliases: ['Renegade Row', 'Renegade / Plank Row'], groups: ['Back', 'Core'], focus: 'Upper back + core', equipment: ['Dumbbells'], cue: 'Plank on the dumbbells, row without rocking the hips.', source: `${C01} (as "Renegade / Plank Row"); ${UBSL}` },
  { id: 'gorilla-row', name: 'Gorilla Row', aliases: [], groups: ['Back'], focus: 'Back + lower-back hinge', equipment: ['Dumbbells'], cue: 'Hinge over two DBs, row one arm at a time.', source: `${LBTG}; ${UBBQ}` },
  { id: 'kettlebell-high-pull', name: 'Kettlebell High Pull', aliases: ['KB high pull'], groups: ['Back', 'Shoulders'], focus: 'Upper back + shoulders', equipment: ['Kettlebell'], cue: 'Hinge and drive the hips, pull the KB high, elbow leading wide.', source: UBSL },
  { id: 'wide-row', name: 'Wide Row (pull to the chest)', aliases: ['Wide row'], groups: ['Back'], focus: 'Upper back', equipment: ['Dumbbells'], cue: 'Elbows flared, pull high to the ribs, squeeze.', source: UBSL },
  { id: 'prone-cobra', name: 'Prone Cobra', aliases: [], groups: ['Back', 'Core'], focus: 'Upper back / posture', equipment: ['Mat'], cue: 'Lift the chest, sweep the arms back, squeeze.', source: C02 },

  // ── Biceps / triceps ──
  { id: 'curl', name: 'Curl', aliases: ['Bicep curl', 'Biceps curl'], groups: ['Biceps'], focus: 'Biceps', equipment: ['Dumbbells'], cue: 'Elbows pinned to your sides, no swinging.', source: `${C01}; ${UBBQ}` },
  { id: '21-curls', name: '21 Curls', aliases: ['Twenty-ones'], groups: ['Biceps'], focus: 'Biceps', equipment: ['Dumbbells'], cue: '7 bottom, 7 top, 7 full — go light.', source: C01 },
  { id: 'wide-curl', name: 'Wide Curl', aliases: [], groups: ['Biceps'], focus: 'Biceps', equipment: ['Dumbbells'], cue: 'Hands wider than the shoulders, elbows pinned; hits the inner biceps.', source: UBBQ },
  { id: 'alternating-cross-body-curl', name: 'Alternating Cross-Body Curl', aliases: ['Cross-body curl'], groups: ['Biceps'], focus: 'Biceps', equipment: ['Dumbbells'], cue: 'Curl one DB across toward the opposite shoulder, alternate.', sides: 'alternating', source: UBBQ },
  { id: 'hammer-curl', name: 'Hammer Curl', aliases: [], groups: ['Biceps'], focus: 'Biceps', equipment: ['Dumbbells'], cue: '', source: QN },
  { id: 'overhead-tricep-extensions', name: 'Overhead Tricep Extensions', aliases: ['Overhead triceps extension'], groups: ['Triceps'], focus: 'Triceps', equipment: ['Dumbbells'], cue: '', source: QN },
  { id: 'triceps-kickback', name: 'Triceps Kickback', aliases: ['Kickback'], groups: ['Triceps'], focus: 'Triceps', equipment: ['Dumbbells'], cue: 'Hinge over, upper arm still, extend fully.', source: LBTG },
  { id: 'overhead-press-to-triceps-extension', name: 'Overhead Press to Triceps Extension', aliases: [], groups: ['Shoulders', 'Triceps'], focus: 'Shoulders + Triceps', equipment: ['Dumbbells'], cue: 'Press overhead, then lower into a triceps extension.', source: LBTG },
  { id: 'glute-bridge-skull-crusher', name: 'Glute Bridge Skull Crusher', aliases: [], groups: ['Triceps', 'Glutes'], focus: 'Triceps + glutes', equipment: ['Dumbbells', 'Mat'], cue: 'Hold the bridge up, lower the DBs to the forehead, press up.', source: LBTG },
  { id: 'triceps-push-up', name: 'Triceps Push-Up', aliases: [], groups: ['Triceps', 'Chest'], focus: 'Triceps · knees to scale', equipment: ['Bodyweight', 'Mat'], cue: 'Elbows tucked straight back, hands under the chest.', easier: 'From the knees', source: LBTG },

  // ── Chest / shoulders ──
  { id: 'dumbbell-floor-press', name: 'Dumbbell Floor Press', aliases: ['Floor press'], groups: ['Chest'], focus: 'Chest', equipment: ['Dumbbells', 'Mat'], cue: 'Press from the mat; floor caps the elbows.', source: C02 },
  { id: 'dumbbell-floor-fly', name: 'Dumbbell Floor Fly', aliases: ['Floor fly'], groups: ['Chest'], focus: 'Chest', equipment: ['Dumbbells', 'Mat'], cue: 'Soft elbows, open wide, squeeze together.', source: C02 },
  { id: 'push-up', name: 'Push-Up', aliases: ['Pushup'], groups: ['Chest'], focus: 'Chest · knees to scale', equipment: ['Bodyweight', 'Mat'], cue: 'Straight line from hips to shoulders.', easier: 'From the knees', source: C02 },
  { id: 'dumbbell-overhead-press', name: 'Dumbbell Overhead Press', aliases: ['Shoulder press', 'OHP'], groups: ['Shoulders'], focus: 'Shoulders', equipment: ['Dumbbells'], cue: "Ribs down, press overhead, don't arch the low back.", source: `${C02}; ${UBSL}` },
  { id: 'lateral-raise', name: 'Lateral Raise', aliases: ['Side raise'], groups: ['Shoulders'], focus: 'Shoulders', equipment: ['Dumbbells'], cue: 'Lead with the elbows, go lighter than you think.', source: `${C02}; ${UBSL}` },
  { id: 'front-raise', name: 'Front Raise', aliases: [], groups: ['Shoulders'], focus: 'Shoulders', equipment: ['Dumbbells'], cue: 'Raise the DBs to eye level, lower slow and controlled.', source: UBSL },
  { id: 'arnold-press', name: 'Arnold Press', aliases: [], groups: ['Shoulders'], focus: 'Shoulders · go light', equipment: ['Dumbbells'], cue: 'Rotate the palms as you press up.', source: `${C02}; ${UBSL}` },

  // ── Core ──
  { id: 'push-up-to-superman', name: 'Push-Up to Superman', aliases: ['3 Push-Ups to Superman'], groups: ['Core', 'Chest', 'Back'], focus: 'Chest/tri + back ext', equipment: ['Mat'], cue: '3 push-ups, then lift into a superman.', source: `${C01}; ${LBTG}` },
  { id: 'bicycle-crunch', name: 'Bicycle Crunch', aliases: [], groups: ['Core'], focus: 'Core · obliques', equipment: ['Mat'], cue: 'Slow, elbow to opposite knee, easy on the neck.', source: C01 },
  { id: 'straight-arm-opposite-leg-cross-raise', name: 'Straight-Arm Opposite-Leg Cross Raise', aliases: ['Cross raise'], groups: ['Core'], focus: 'Core · contralateral', equipment: ['Mat'], cue: 'Reach arm and opposite leg up to meet.', source: C01 },
  { id: 'v-sit-biceps-hold', name: 'V-Sit Biceps Hold', aliases: ['V-sit curl'], groups: ['Core', 'Biceps'], focus: 'Core + Biceps · iso', equipment: ['Dumbbells', 'Mat'], cue: 'Hold the V, curl light dumbbells.', source: C01 },
  { id: 'plank-shoulder-taps', name: 'Plank Shoulder Taps', aliases: ['Shoulder taps'], groups: ['Core', 'Shoulders'], focus: 'Core + shoulder stability', equipment: ['Mat'], cue: 'Tap opposite shoulder, keep the hips still.', source: C02 },
  { id: 'russian-twist', name: 'Russian Twist', aliases: [], groups: ['Core'], focus: 'Core · obliques', equipment: ['Mat'], cue: 'Rotate side to side, tap the floor each side.', source: C02 },
  { id: 'hollow-body-hold', name: 'Hollow Body Hold', aliases: ['Hollow hold'], groups: ['Core'], focus: 'Core · isometric', equipment: ['Mat'], cue: 'Low back flat, lift shoulders and legs.', source: C02 },
  { id: 'bird-dog-crunch', name: 'Bird Dog Crunch', aliases: [], groups: ['Core', 'Back'], focus: 'Core + low back', equipment: ['Mat'], cue: 'Extend opposite arm/leg, then draw elbow to knee under you.', source: LBTG },
  { id: 'dead-bug', name: 'Dead Bug', aliases: [], groups: ['Core'], focus: 'Core stability + low back', equipment: ['Mat'], cue: 'Low back flat, lower opposite arm and leg.', source: LBTG },
  { id: 'forearm-plank-hold', name: 'Forearm Plank Hold', aliases: ['Plank', 'Forearm plank'], groups: ['Core'], focus: 'Full core + brace', equipment: ['Mat'], cue: 'Elbows under the shoulders, squeeze, hips level.', source: `${LBTG}; ${UBSL}; ${UBBQ}` },
  { id: 'kneeling-wood-chops', name: 'Kneeling Wood Chops', aliases: ['Wood chop'], groups: ['Core'], focus: 'Obliques + rotation', equipment: ['Dumbbells', 'Mat'], cue: 'Tall kneeling, pull across the body hip to opposite shoulder.', source: UBSL },
  { id: 'tripods', name: 'Tripods', aliases: [], groups: ['Core', 'Shoulders'], focus: 'Core + shoulders', equipment: ['Mat'], cue: 'From a bear position, lift one hand and reach, hips square.', source: UBSL },
  { id: 'bird-dog', name: 'Bird Dog', aliases: [], groups: ['Core', 'Back'], focus: 'Core + upper back', equipment: ['Mat'], cue: 'Extend opposite arm/leg, reach long, slow and controlled.', source: UBSL },
  { id: 'glute-bridge-straight-arm-pullover', name: 'Glute Bridge Straight-Arm Pullover', aliases: ['Bridge pullover'], groups: ['Back', 'Glutes', 'Core'], focus: 'Upper back + glutes', equipment: ['Dumbbells', 'Mat'], cue: 'Hold a glute bridge, one DB in both hands; sweep straight arms overhead and back.', source: UBBQ },
];

/**
 * What `npm run import-bank -- <folder> --apply` adds: new exercises from Annie's own notes, and
 * fills for card exercises (only fields that were empty). Stored in ./bank-imported.json.
 */
export const ImportedBank = z.object({
  /** Where the bank came from, e.g. "Annie Exercise Library (spreadsheet)". */
  source: z.string().optional(),
  /** True once Annie's spreadsheet is imported: `exercises` IS the whole bank (cards matched in). */
  replaceCards: z.boolean().optional(),
  exercises: z.array(ExerciseSchema),
  fills: z.record(z.string(), ExerciseSchema.partial()),
});
export type ImportedBank = z.infer<typeof ImportedBank>;

export function applyImport(cards: Exercise[], imp: ImportedBank): Exercise[] {
  if (imp.replaceCards) return imp.exercises.map((e) => (imp.fills[e.id] ? { ...e, ...imp.fills[e.id] } : e));
  const merged = cards.map((e) => {
    const f = imp.fills[e.id];
    return f ? { ...e, ...f, aliases: [...new Set([...e.aliases, ...(f.aliases ?? [])])] } : e;
  });
  return [...merged, ...imp.exercises];
}

/** Annie's whole bank as shipped: her card moves plus anything imported from her notes. */
export const BANK: Exercise[] = applyImport(CARD_BANK, ImportedBank.parse(imported));

export const GROUPS = ['Legs', 'Glutes', 'Back', 'Biceps', 'Triceps', 'Chest', 'Shoulders', 'Core'] as const;
export const EQUIPMENT = ['Dumbbells', 'Kettlebell', 'Bench', 'Bodyweight', 'Mat', 'Wall', 'TRX', 'Med Ball', 'Bike', 'Battle Rope', 'Jump Rope'] as const;
/** Annie's categories (her spreadsheet's order): the bank's and picker's main filter. */
export { CATEGORIES } from './schema';

/** Search Annie's bank: every word must match name, alias, focus, category, muscles, group or equipment. Name matches rank first. */
export function searchBank(list: Exercise[], query: string): Exercise[] {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const short: Record<string, string> = { db: 'dumbbells', kb: 'kettlebell', rdl: 'romanian deadlift', abs: 'core', tris: 'triceps', bis: 'biceps', shoulder: 'shoulders', glute: 'glutes', quads: 'legs', quad: 'legs', hamstrings: 'legs', delts: 'shoulders', ohp: 'overhead press', renegade: 'renegade' };
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [...list].sort((a, b) => a.name.localeCompare(b.name));
  const scored: [Exercise, number][] = [];
  for (const e of list) {
    const name = norm([e.name, ...e.aliases].join(' '));
    const all = norm([name, e.focus, e.category ?? '', e.primaryMuscle ?? '', ...(e.secondaryMuscles ?? []), ...e.groups, ...e.equipment].join(' '));
    const compact = all.replace(/ /g, '');
    let score = 0;
    let ok = true;
    for (const w0 of words) {
      const variants = [w0, short[w0] ?? '', w0.endsWith('s') && w0.length > 3 ? w0.slice(0, -1) : ''].filter(Boolean);
      if (variants.some((w) => name.includes(w))) score += 2;
      else if (variants.some((w) => all.includes(w) || compact.includes(w.replace(/ /g, '')))) score += 1;
      else { ok = false; break; }
    }
    if (ok) scored.push([e, score]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).map(([e]) => e);
}
