import { BONES, FAR_OFFSET, FLOOR_Y, FRONT, JOINT_R, MOTION } from './art-style';
import type { ArtData, ArtJoint, ArtKey } from './types';

// How a picture moves. Keyframes hold joint positions; between them we interpolate ANGLES and
// re-solve each limb (two-bone IK), so bones never stretch or shrink mid-motion:
//  - the torso turns about whichever end stays put (the hips in a squat, the shoulders in a bridge)
//  - a hand or foot that's in the same place in both keyframes stays exactly there (planted)
//  - any other hand or foot swings around its shoulder or hip, then the elbow or knee is solved
// The renderer (art-shapes.ts), the checks (art-check.ts) and the review sheets all use this file.

export type Pt = [number, number];
export interface Limb { root: Pt; mid: Pt; end: Pt; toe?: Pt }
export interface Skeleton {
  view: 'side' | 'front';
  hip: Pt;
  sh: Pt;
  hd: Pt;
  /** Front view: the torso's four corners (forest side first). */
  corners?: { shA: Pt; shB: Pt; hipA: Pt; hipB: Pt };
  arm: Limb;
  arm2: Limb;
  leg: Limb;
  leg2: Limb;
  /** One angle per gear item, degrees. */
  gearAngles: number[];
  /**
   * Per gear item with `points` (a slammed med ball, a jump rope's loop): the spot, and how far the item
   * is from its holder toward it (1 = there; 0 = in the hand). null = held as usual.
   */
  gearPoints?: ({ p: Pt; w: number } | null)[];
}

// ── Vector helpers ──
export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
export const len = (a: Pt) => Math.hypot(a[0], a[1]);
export const dist = (a: Pt, b: Pt) => len(sub(a, b));
export const unit = (a: Pt): Pt => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
export const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
export const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const lerpPt = (a: Pt, b: Pt, f: number): Pt => [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
const angleOf = (v: Pt) => Math.atan2(v[1], v[0]);
const polar = (ang: number, l: number): Pt => [Math.cos(ang) * l, Math.sin(ang) * l];
/** Shortest turn from a to b, radians. */
export const turn = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const lerpVec = (a: Pt, b: Pt, f: number): Pt => polar(angleOf(a) + turn(angleOf(a), angleOf(b)) * f, lerp(len(a), len(b), f));
const rotate = (v: Pt, deg: number): Pt => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const near = (a: Pt, b: Pt, tol = 0.5) => dist(a, b) <= tol;

/** Two-bone IK: the middle joint for a limb from `root` to `end`, bending to `side` (±1). */
export function solveMid(root: Pt, end: Pt, l1: number, l2: number, side: number): { mid: Pt; end: Pt } {
  let d = dist(root, end);
  const dir = unit(sub(end, root));
  const max = l1 + l2 - 1e-6, min = Math.abs(l1 - l2) + 1e-6;
  let e = end;
  if (d > max) { d = max; e = add(root, mul(dir, d)); }
  if (d < min) { d = min; e = add(root, mul(dir, d)); }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp: Pt = [-dir[1], dir[0]];
  return { mid: add(add(root, mul(dir, a)), mul(perp, h * (side || 1))), end: e };
}
const bendOf = (l: Limb) => { const c = cross(sub(l.end, l.root), sub(l.mid, l.root)); return Math.abs(c) < 1 ? 0 : Math.sign(c); };

/** The figure's ground level for a joint: its center sits this high when it touches the floor. */
export const floorFor = (j: string) => FLOOR_Y - (JOINT_R[j] ?? 3);

function defaultToe(kn: Pt, ft: Pt, facing: number): Pt {
  // Flat along the floor when the ankle is down; otherwise a relaxed ankle (foot square to the shin).
  if (ft[1] >= floorFor('ft') - 1.5) return [ft[0] + facing * BONES.foot, ft[1] + 0.25];
  const d = unit(sub(ft, kn));
  return add(ft, mul([d[1] * facing, -d[0] * facing], BONES.foot));
}

function offsetLimb(l: Limb, o: Pt): Limb {
  return { root: add(l.root, o), mid: add(l.mid, o), end: add(l.end, o), toe: l.toe && add(l.toe, o) };
}
function mirrorLimb(l: Limb, origin: Pt, axis: Pt): Limb {
  const m = (p: Pt): Pt => { const v = sub(p, origin); return add(origin, sub(mul(axis, 2 * dot(v, axis)), v)); };
  return { root: m(l.root), mid: m(l.mid), end: m(l.end), toe: l.toe && m(l.toe) };
}

function gearPointsAt(art: ArtData, i: number): ({ p: Pt; w: number } | null)[] {
  return art.gear.map((g) => { const p = g.points?.[i] as Pt | null | undefined; return p ? { p, w: 1 } : null; });
}

function gearAnglesAt(art: ArtData, i: number): number[] {
  return art.gear.map((g) => (Array.isArray(g.angle) ? (g.angle[i] ?? g.angle[g.angle.length - 1] ?? 0) : (g.angle ?? 0)));
}

/** One keyframe with every limb filled in (far limbs, toes, head). */
export function resolveKey(art: ArtData, k: ArtKey, gearAngles: number[]): Skeleton {
  const f = art.facing;
  const hd = k.hd ?? add(k.sh, mul(unit(sub(k.sh, k.hip)), BONES.neck));
  if (art.view === 'side') {
    const arm: Limb = { root: k.sh, mid: k.el, end: k.ha };
    const leg: Limb = { root: k.hip, mid: k.kn, end: k.ft, toe: k.to ?? defaultToe(k.kn, k.ft, f) };
    const back: Pt = [-FAR_OFFSET * f, 0];
    const arm2: Limb = k.el2 && k.ha2 ? { root: k.sh, mid: k.el2, end: k.ha2 } : offsetLimb(arm, back);
    const leg2: Limb = k.kn2 && k.ft2
      ? { root: k.hip, mid: k.kn2, end: k.ft2, toe: k.to2 ?? defaultToe(k.kn2, k.ft2, f) }
      : { ...offsetLimb(leg, back), toe: k.to2 ?? add(leg.toe!, back) };
    return { view: 'side', hip: k.hip, sh: k.sh, hd, arm, arm2, leg, leg2, gearAngles };
  }
  // Front view: hip and sh are the CENTERS of the pelvis and shoulders.
  const u = unit(sub(k.sh, k.hip));
  const left: Pt = mul([u[1], -u[0]], f); // the forest side (viewer's left when facing = 1)
  const shA = add(k.sh, mul(left, FRONT.shoulderHalf)), shB = sub(k.sh, mul(left, FRONT.shoulderHalf));
  const hipA = add(k.hip, mul(left, FRONT.hipHalf)), hipB = sub(k.hip, mul(left, FRONT.hipHalf));
  const footOut = (ft: Pt, out: Pt): Pt => (ft[1] >= floorFor('ft') - 1.5 ? [ft[0] + Math.sign(out[0] || 1) * FRONT.foot, ft[1] + 0.4] : add(ft, mul(out, FRONT.foot)));
  const arm: Limb = { root: shA, mid: k.el, end: k.ha };
  const leg: Limb = { root: hipA, mid: k.kn, end: k.ft, toe: k.to ?? footOut(k.ft, left) };
  const arm2 = k.el2 && k.ha2 ? { root: shB, mid: k.el2, end: k.ha2 } : mirrorLimb(arm, k.hip, u);
  const leg2 = k.kn2 && k.ft2 ? { root: hipB, mid: k.kn2, end: k.ft2, toe: k.to2 ?? footOut(k.ft2, mul(left, -1)) } : mirrorLimb(leg, k.hip, u);
  return { view: 'front', hip: k.hip, sh: k.sh, hd, corners: { shA, shB, hipA, hipB }, arm, arm2, leg, leg2, gearAngles };
}

/** A hold (one keyframe) breathes: the torso rocks a little about the hips; hands and feet stay put. */
function breathKey(art: ArtData, k: ArtKey): ArtKey {
  const before = resolveKey(art, k, []);
  // Rock the way that keeps every hand within reach (toward planted hands in a plank).
  const reachable = (d: number) => [before.arm, before.arm2].every((l) =>
    dist(add(k.hip, rotate(sub(l.root, k.hip), d)), l.end) <= dist(l.root, l.mid) + dist(l.mid, l.end) + 1e-6);
  const deg = reachable(-MOTION.breathDeg * art.facing) ? -MOTION.breathDeg * art.facing : MOTION.breathDeg * art.facing;
  const sh = add(k.hip, rotate(sub(k.sh, k.hip), deg));
  const hd = k.hd ? add(k.hip, rotate(sub(k.hd, k.hip), deg)) : undefined;
  // The shoulder points turn with the torso; each elbow is re-solved so the hands stay put.
  // (A straight limb can't reach its old hand or foot once the torso moves: then the end comes along.)
  const solve = (root: Pt, el: Pt, ha: Pt) => {
    const side = Math.sign(cross(sub(ha, root), sub(el, root))) || 1;
    const moved = add(k.hip, rotate(sub(root, k.hip), deg));
    return solveMid(moved, ha, dist(root, el), dist(el, ha), side);
  };
  const re = (root: Pt, el: Pt, ha: Pt) => solve(root, el, ha).mid;
  // Face-on, the hip corners turn with the torso too, so the knees are re-solved (feet stay put).
  const legs = art.view === 'front' ? {
    kn: re(before.leg.root, k.kn, k.ft),
    ...(k.kn2 && k.ft2 ? { kn2: re(before.leg2.root, k.kn2, k.ft2) } : {}),
  } : {};
  const arm = solve(before.arm.root, k.el, k.ha);
  const arm2 = k.el2 && k.ha2 ? solve(before.arm2.root, k.el2, k.ha2) : undefined;
  return {
    ...k, label: 'Breath', sh, hd, pass: false,
    el: arm.mid, ha: arm.end,
    ...(arm2 ? { el2: arm2.mid, ha2: arm2.end } : {}),
    ...legs,
  };
}

interface Prepared { keys: ArtKey[]; skels: Skeleton[]; seq: number[]; stops: number[]; tempo: number }
const cache = new WeakMap<ArtData, Prepared>();

function prepare(art: ArtData): Prepared {
  const hit = cache.get(art);
  if (hit) return hit;
  const keys = art.keys.length === 1 ? [art.keys[0]!, breathKey(art, art.keys[0]!)] : art.keys;
  const skels = keys.map((k, i) => ({ ...resolveKey(art, k, gearAnglesAt(art, Math.min(i, art.keys.length - 1))), gearPoints: gearPointsAt(art, Math.min(i, art.keys.length - 1)) }));
  const n = keys.length;
  const seq = art.loop === 'cycle' || n === 2 ? [...Array(n).keys()] : [...Array(n).keys(), ...[...Array(n - 2).keys()].map((i) => n - 2 - i)];
  const stops = seq.map((ki, i) => (keys[ki]!.pass ? -1 : i)).filter((i) => i >= 0);
  const tempo = art.keys.length === 1 ? Math.max(MOTION.breathTempo, art.tempo ?? 0) : (art.tempo ?? MOTION.tempo);
  const p = { keys, skels, seq, stops, tempo };
  cache.set(art, p);
  return p;
}

/** Seconds for one loop of this picture. */
export const loopSeconds = (art: ArtData) => prepare(art).tempo;

/** Smooth start and stop. */
const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;

/** Which two keyframes, and how far between them, at loop phase u (0..1). */
export function segmentAt(art: ArtData, u: number): { a: number; b: number; f: number } {
  const { seq, stops } = prepare(art);
  const L = seq.length;
  const x = (((u % 1) + 1) % 1) * L;
  let s = x;
  if (stops.length) {
    // Ease across each stretch from one stop to the next (pass-through keyframes don't pause).
    let j = stops.length - 1;
    for (let i = 0; i < stops.length; i++) if (stops[i]! <= x) j = i;
    const from = stops[j]!;
    const to = j + 1 < stops.length ? stops[j + 1]! : stops[0]! + L;
    const span = to - from;
    const local = ((x - from + L) % L) / span;
    s = from + ease(local) * span;
  }
  const seg = Math.floor(s) % L;
  return { a: seq[seg]!, b: seq[(seg + 1) % L]!, f: s - Math.floor(s) };
}

function interpLimb(A: Limb, B: Limb, root: Pt, f: number, endJoint: string, floorOn: boolean, natural: number, straight = false): Limb {
  const l1 = lerp(dist(A.root, A.mid), dist(B.root, B.mid), f);
  const l2 = lerp(dist(A.mid, A.end), dist(B.mid, B.end), f);
  let end = near(A.end, B.end) || straight ? lerpPt(A.end, B.end, f) : add(root, lerpVec(sub(A.end, A.root), sub(B.end, B.root), f));
  if (floorOn) end = [end[0], Math.min(end[1], floorFor(endJoint))];
  const sa = bendOf(A), sb = bendOf(B);
  // Straight in both keyframes: bend the anatomical way if the limb has to fold a little in between.
  const side = sa && sb ? (f < 0.5 ? sa : sb) : sa || sb || natural;
  const solved = solveMid(root, end, l1, l2, side);
  let toe: Pt | undefined;
  if (A.toe && B.toe) {
    toe = add(solved.end, lerpVec(sub(A.toe, A.end), sub(B.toe, B.end), f));
    if (floorOn) toe = [toe[0], Math.min(toe[1], floorFor('to'))];
  }
  return { root, mid: solved.mid, end: solved.end, toe };
}

/** The whole figure at loop phase u (0..1). */
export function poseAt(art: ArtData, u: number): Skeleton {
  const { skels } = prepare(art);
  const { a, b, f } = segmentAt(art, u);
  return blend(art, skels[a]!, skels[b]!, f);
}

/** The figure exactly at keyframe i (no interpolation). */
export function keyPose(art: ArtData, i: number): Skeleton {
  return prepare(art).skels[i]!;
}

export function blend(art: ArtData, A: Skeleton, B: Skeleton, f: number): Skeleton {
  if (f <= 0) return A;
  if (f >= 1) return B;
  // Torso: turn about the end that stays put.
  let hip: Pt, sh: Pt;
  if (near(A.sh, B.sh) && !near(A.hip, B.hip)) { sh = lerpPt(A.sh, B.sh, f); hip = add(sh, lerpVec(sub(A.hip, A.sh), sub(B.hip, B.sh), f)); }
  else { hip = lerpPt(A.hip, B.hip, f); sh = add(hip, lerpVec(sub(A.sh, A.hip), sub(B.sh, B.hip), f)); }
  const hd = add(sh, lerpVec(sub(A.hd, A.sh), sub(B.hd, B.sh), f));
  let roots: { arm: Pt; arm2: Pt; leg: Pt; leg2: Pt };
  let corners: Skeleton['corners'];
  if (art.view === 'side') {
    const off = (ra: Pt, sa: Pt, rb: Pt, sb: Pt) => lerpPt(sub(ra, sa), sub(rb, sb), f);
    roots = {
      arm: add(sh, off(A.arm.root, A.sh, B.arm.root, B.sh)), arm2: add(sh, off(A.arm2.root, A.sh, B.arm2.root, B.sh)),
      leg: add(hip, off(A.leg.root, A.hip, B.leg.root, B.hip)), leg2: add(hip, off(A.leg2.root, A.hip, B.leg2.root, B.hip)),
    };
  } else {
    const u = unit(sub(sh, hip));
    const left: Pt = mul([u[1], -u[0]], art.facing);
    corners = {
      shA: add(sh, mul(left, FRONT.shoulderHalf)), shB: sub(sh, mul(left, FRONT.shoulderHalf)),
      hipA: add(hip, mul(left, FRONT.hipHalf)), hipB: sub(hip, mul(left, FRONT.hipHalf)),
    };
    roots = { arm: corners.shA, arm2: corners.shB, leg: corners.hipA, leg2: corners.hipB };
  }
  // Side view: knees fold so the shin goes behind the body, elbows so the forearm comes forward.
  const kneeSide = art.view === 'side' ? -art.facing : 1, elbowSide = art.view === 'side' ? art.facing : 1;
  const st = new Set<string>(art.straight ?? []);
  const out: Skeleton = {
    view: art.view, hip, sh, hd, corners, gearAngles: [],
    arm: interpLimb(A.arm, B.arm, roots.arm, f, 'ha', true, elbowSide, st.has('ha')),
    arm2: interpLimb(A.arm2, B.arm2, roots.arm2, f, 'ha2', true, elbowSide, st.has('ha2')),
    leg: interpLimb(A.leg, B.leg, roots.leg, f, 'ft', true, kneeSide, st.has('ft')),
    leg2: interpLimb(A.leg2, B.leg2, roots.leg2, f, 'ft2', true, kneeSide, st.has('ft2')),
  };
  // Equipment turns WITH whatever holds it: the angle is interpolated relative to the forearm
  // (or, resting on the body, the torso), the short way round, so a dumbbell stays fixed in the hand.
  out.gearAngles = A.gearAngles.map((a, i) => {
    const at = art.gear[i]?.at ?? 'ha';
    const ra = gearRef(A, at), rb = gearRef(B, at), rn = gearRef(out, at);
    const relA = a - ra, relB = (B.gearAngles[i] ?? a) - rb;
    return rn + relA + (turn((relA * Math.PI) / 180, (relB * Math.PI) / 180) * 180 / Math.PI) * f;
  });
  // An item that leaves the hands (a slammed med ball) travels between the hands and its spot.
  if (A.gearPoints || B.gearPoints) {
    out.gearPoints = art.gear.map((_, i) => {
      const a = A.gearPoints?.[i] ?? null, b = B.gearPoints?.[i] ?? null;
      if (a && b) return { p: lerpPt(a.p, b.p, f), w: lerp(a.w, b.w, f) };
      if (b) return { p: b.p, w: b.w * f };
      if (a) return { p: a.p, w: a.w * (1 - f) };
      return null;
    });
  }
  return out;
}

/** The direction (degrees) that held equipment turns with: the holding forearm, or the torso. */
export function gearRef(s: Skeleton, at: 'ha' | 'ha2' | 'hip' | 'sh' | 'ft'): number {
  const [a, b] = at === 'ha' ? [s.arm.mid, s.arm.end] : at === 'ha2' ? [s.arm2.mid, s.arm2.end] : at === 'ft' ? [s.leg.mid, s.leg.end] : [s.hip, s.sh];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

/** Where a named joint is in a skeleton. */
export function jointOf(s: Skeleton, j: ArtJoint): Pt {
  switch (j) {
    case 'hd': return s.hd;
    case 'sh': return s.sh;
    case 'hip': return s.hip;
    case 'el': return s.arm.mid;
    case 'ha': return s.arm.end;
    case 'kn': return s.leg.mid;
    case 'ft': return s.leg.end;
    case 'to': return s.leg.toe ?? s.leg.end;
    case 'el2': return s.arm2.mid;
    case 'ha2': return s.arm2.end;
    case 'kn2': return s.leg2.mid;
    case 'ft2': return s.leg2.end;
    case 'to2': return s.leg2.toe ?? s.leg2.end;
  }
}

/** Every keyframe as the loop plays them, for the still and review sheets. */
export const keyCount = (art: ArtData) => art.keys.length;
