// The house style for exercise pictures, as numbers. docs/art-style.md explains each one.
// The renderer (shared/art-shapes.ts), the motion (shared/art-pose.ts), the checks
// (shared/art-check.ts) and the review sheets all read these, so a picture can't drift from them.

/** The drawing grid: 120 wide × 112 tall, y grows downwards. */
export const GRID = { w: 120, h: 112 } as const;

/** Top edge of the floor line. A joint "touches the floor" when its outline reaches this. */
export const FLOOR_Y = 108;
/** Seat height of a flat bench (top of the pad): about knee height. */
export const BENCH_TOP = 85;
export const BENCH_PAD = 4.5;

/**
 * Bone lengths in grid units. Every picture uses these exactly (±3%), so all figures are the
 * same size. A standing figure: ankle y 105, knee 83, hip 61, shoulder 36, head center 26.
 */
export const BONES = {
  neck: 10, // shoulder point → head center
  torso: 25, // hip → shoulder (side view); hip center → shoulder center (front view)
  upperArm: 14,
  forearm: 13,
  thigh: 22,
  shin: 22,
  foot: 7, // ankle → toe
} as const;
export type Bone = keyof typeof BONES;

/** Front view only: shoulder width and hip width (center to each side). */
export const FRONT = { shoulderHalf: 8, hipHalf: 5.5, foot: 3.6, outline: 4 } as const; // face-on, the foot points at you: a short stub

/** Side view: a far limb that mirrors the near one is drawn this far behind it. */
export const FAR_OFFSET = 4.5;

/** Line weights (stroke widths) and round parts, in grid units. */
export const STROKE = {
  torso: 11,
  upperArm: 6.5,
  forearm: 5.5,
  thigh: 8,
  shin: 7,
  foot: 5.5,
  halo: 1.6, // the gap drawn around near-side limbs so they read in front of the body
  floor: 2.4,
} as const;
export const HEAD_R = 6.5;
export const HAND_R = 3;
/** The small light dot that marks a near-side joint (shoulder, elbow, hip, knee). */
export const JOINT_DOT_R = 1.15;
/** Below this size (CSS px) pictures drop the joint dots: at 40 px they'd be sub-pixel specks. */
export const SMALL_PX = 60;

/** How far each joint's outline reaches from its center: used for floor contact and the grid check. */
export const JOINT_R: Record<string, number> = {
  hd: HEAD_R, sh: STROKE.torso / 2, hip: STROKE.torso / 2,
  el: STROKE.upperArm / 2, el2: STROKE.upperArm / 2, ha: HAND_R, ha2: HAND_R,
  kn: STROKE.thigh / 2, kn2: STROKE.thigh / 2, ft: STROKE.shin / 2, ft2: STROKE.shin / 2,
  to: STROKE.foot / 2, to2: STROKE.foot / 2,
};

/** Equipment sizes. Drawn once in shared/art-shapes.ts and reused by every picture. */
export const GEAR = {
  dumbbell: { bar: 11, barW: 2.4, plateW: 4, plateH: 8.2, endR: 4.3, hubR: 1.5 },
  kettlebell: { bellR: 5.4, drop: 8, handleW: 6.4 },
  // Dec 11 2026: a medicine ball held in both hands; TRX straps and a battle rope run from the hand to a fixed anchor.
  medball: { r: 6.2, seam: 1.1 },
  strap: { w: 1.6, handleW: 1.8, handleL: 4.2, anchorR: 1.8 },
  rope: { w: 2.2, waves: 3, amp: 2.6 },
  jumprope: { w: 1.3 },
  legext: { lever: 2.4, rollerR: 2.2, plateR: 4.3, pivotR: 1.8, front: 2.6 },
} as const;

/**
 * A stationary bike, side view (Dec 11 2026), relative to its crank's center (x, crankY), for a rider
 * facing right (mirrored for facing −1): the seat top, the handlebar, the flywheel in front, a floor bar.
 */
export const BIKE = { crankY: 92, crankR: 5.5, seat: [-16, 64], seatW: 11, bar: [20, 50], flywheel: [19, 92], flywheelR: 10, base: [-28, 32] } as const;

/** Motion defaults. */
export const MOTION = {
  tempo: 2.4, // seconds for one rep (one full loop)
  breathTempo: 4, // a hold's slow breathing loop
  breathDeg: 1.6, // how far the torso rocks on a breath
  fps: 30,
} as const;

/** Colors are CSS variables, so the timer's dark field can recolor the same picture. */
export const PAINT = {
  near: 'var(--art-near)',
  far: 'var(--art-far)',
  iron: 'var(--art-iron)',
  floor: 'var(--art-floor)',
  prop: 'var(--art-prop)',
  mat: 'var(--art-mat)',
  halo: 'var(--art-halo)',
} as const;
export type Paint = keyof typeof PAINT;

/** The timer's dark work field (and the class TV): the same picture drawn light. Mirrors src/styles.css. */
export const PAINT_DARK: Record<Paint, string> = {
  near: '#f4f7f1',
  far: '#a3bd96',
  iron: '#d5e3d0',
  floor: 'rgba(255,255,255,0.22)',
  prop: 'rgba(255,255,255,0.16)',
  mat: 'rgba(255,255,255,0.1)',
  halo: '#1f2b1d',
};
/** The timer's pale rest field: light colors, with the halo matching that field. */
export const REST_FIELD = '#d9e6d3';

/** Every size the app draws a picture at (CSS px), for review sheets (`--sizes app`). */
export const APP_SIZES = [
  { label: 'List · 40', size: 40, crop: 'still', field: 'light' },
  { label: 'See the moves · 72', size: 72, crop: 'motion', field: 'light' },
  { label: 'Move sheet · 150', size: 150, crop: false, field: 'light' },
  { label: 'Timer rest · phone', size: 146, crop: false, field: 'rest' },
  { label: 'Timer work · phone', size: 146, crop: false, field: 'dark' },
  { label: 'TV', size: 320, crop: false, field: 'dark' },
] as const;

/** The default color values (the light background used in Studio, See the moves and review sheets). */
export const PAINT_LIGHT: Record<Paint, string> = {
  near: '#1f2b1d', // forest
  far: '#a3bd96', // sage
  iron: '#3b4a37',
  floor: '#c9d8c2',
  prop: '#d5e3d0',
  mat: '#e2ecde',
  halo: '#f1f6ee',
};
