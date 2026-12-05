// The pose builder (used by `npm run art:pose`, scripts/art/pose-cli.ts):
//   npm run art:pose -- <exercise-id>          → print each keyframe's bone angles and lengths
//   npm run art:pose -- --build <spec.json>    → print keyframes (joint positions) built from angles
//
// Drafting helper for pictures (docs/art-style.md → "Drafting with angles"). You describe a pose
// the way a trainer would ("shins lean forward 25°, torso 35° from upright") and it returns joint
// positions with the house bone lengths exactly, so the ±3% check passes by construction.
//
// Angles are in degrees on the grid: 0 = right, 90 = down, 180 = left, -90 = up. Each bone's
// angle points AWAY from the body: torso hip → shoulder, thigh hip → knee, shin knee → ankle,
// upperArm shoulder → elbow, forearm elbow → hand, foot ankle → toe, neck shoulder → head.
//
// Spec file: { "view": "side", "facing": 1, "keys": [ KeySpec, … ] } where a KeySpec is
//   { "label": "Bottom",
//     "root": { "joint": "ft", "at": [60, 104.5] },     // ft | ft2 | hip | sh | ha | ha2 (front view: hip)
//     "torso": -55, "thigh": 10, "shin": 115, "upperArm": 80, "forearm": -60,
//     "thigh2": …, "shin2": …, "upperArm2": …, "forearm2": …, "foot": 0, "foot2": …, "neck": …,
//     "reach": { "ha": { "at": [70, 60] } },             // put a hand/foot there and solve the elbow/knee
//     "pass": true, "contacts": ["ft2", "to2"] }
// Leave out a far limb to draw it as a copy of the near one (side view) or a mirror (front view).

import { cross, dist, solveMid, sub, type Pt } from '../../shared/art-pose';
import { BONES, FRONT } from '../../shared/art-style';
import type { ArtKey } from '../../shared/types';

type Deg = number;
type ReachJoint = 'ha' | 'ha2' | 'ft' | 'ft2';
export interface KeySpec {
  label: string;
  root: { joint: 'ft' | 'ft2' | 'hip' | 'sh' | 'ha' | 'ha2'; at: Pt };
  torso: Deg;
  thigh?: Deg; shin?: Deg; upperArm?: Deg; forearm?: Deg;
  thigh2?: Deg; shin2?: Deg; upperArm2?: Deg; forearm2?: Deg;
  foot?: Deg; foot2?: Deg; neck?: Deg;
  /** Place a hand or foot at a point; the elbow/knee is solved. `bend` ±1 picks the side (front view needs it). */
  reach?: Partial<Record<ReachJoint, { at: Pt; bend?: 1 | -1 }>>;
  pass?: boolean;
  contacts?: string[];
  /** Front view: bones foreshortened in this keyframe, e.g. { "thigh": 0.8 } (suffix 2 for the other side). */
  scale?: Partial<Record<'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'upperArm2' | 'forearm2' | 'thigh2' | 'shin2', number>>;
}
export interface Spec { view?: 'side' | 'front'; facing?: 1 | -1; keys: KeySpec[] }

const rad = (d: Deg) => (d * Math.PI) / 180;
const dir = (d: Deg): Pt => [Math.cos(rad(d)), Math.sin(rad(d))];
const at = (p: Pt, d: Deg, l: number): Pt => [p[0] + Math.cos(rad(d)) * l, p[1] + Math.sin(rad(d)) * l];
const back = (p: Pt, d: Deg, l: number): Pt => at(p, d, -l);
const r2 = (p: Pt): Pt => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];

/** The side an elbow or knee must bend to, for a side-view figure facing `facing` (docs/art-style.md). */
function anatomical(kind: 'arm' | 'leg', root: Pt, end: Pt, l1: number, l2: number, facing: number): Pt {
  for (const s of [1, -1]) {
    const mid = solveMid(root, end, l1, l2, s).mid;
    const a = sub(mid, root), b = sub(end, mid);
    const c = cross(a, b) * facing;
    if (kind === 'leg' ? c >= -1e-6 : c <= 1e-6) return mid;
  }
  return solveMid(root, end, l1, l2, 1).mid;
}

export function buildKey(k: KeySpec, view: 'side' | 'front' = 'side', facing: 1 | -1 = 1): ArtKey {
  const need = (v: Deg | undefined, name: string) => { if (v === undefined) throw new Error(`"${k.label}": give ${name} (or a reach)`); return v; };
  let hip: Pt;
  const r = k.root;
  const L = (bone: 'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin', two = '') => BONES[bone] * (k.scale?.[(bone + two) as keyof NonNullable<KeySpec['scale']>] ?? 1);
  if (r.joint === 'hip') hip = r.at;
  else if (r.joint === 'sh') hip = back(r.at, k.torso, L('torso'));
  else if (r.joint === 'ft' || r.joint === 'ft2') {
    const two = r.joint === 'ft2' ? '2' : '';
    const kn = back(r.at, need(two ? k.shin2 : k.shin, 'shin' + two), L('shin', two));
    hip = back(kn, need(two ? k.thigh2 : k.thigh, 'thigh' + two), L('thigh', two));
  } else {
    const two = r.joint === 'ha2' ? '2' : '';
    const el = back(r.at, need(two ? k.forearm2 : k.forearm, 'forearm' + two), L('forearm', two));
    const sh0 = back(el, need(two ? k.upperArm2 : k.upperArm, 'upperArm' + two), L('upperArm', two));
    hip = back(sh0, k.torso, L('torso'));
  }
  const sh = at(hip, k.torso, L('torso'));
  // Limb roots: the shoulder and hip (side view), or the torso's corners (front view).
  const left: Pt = [dir(k.torso)[1] * facing, -dir(k.torso)[0] * facing];
  const rootOf = (limb: 'arm' | 'leg', two: boolean): Pt => {
    if (view === 'side') return limb === 'arm' ? sh : hip;
    const c = limb === 'arm' ? sh : hip, h = limb === 'arm' ? FRONT.shoulderHalf : FRONT.hipHalf, s = two ? -1 : 1;
    return [c[0] + left[0] * h * s, c[1] + left[1] * h * s];
  };
  const limb = (kind: 'arm' | 'leg', two: boolean): [Pt, Pt] | undefined => {
    const sfx = two ? '2' : '';
    const end = (kind === 'arm' ? 'ha' : 'ft') + sfx as ReachJoint;
    const [a1, a2] = kind === 'arm' ? [k[`upperArm${sfx}` as 'upperArm'], k[`forearm${sfx}` as 'forearm']] : [k[`thigh${sfx}` as 'thigh'], k[`shin${sfx}` as 'shin']];
    const [l1, l2] = kind === 'arm' ? [L('upperArm', sfx), L('forearm', sfx)] : [L('thigh', sfx), L('shin', sfx)];
    const root = rootOf(kind, two);
    const reach = k.reach?.[end] ?? (r.joint === end ? { at: r.at } : undefined);
    if (reach) {
      if (dist(root, reach.at) > l1 + l2 + 0.01) throw new Error(`"${k.label}": ${end} at [${reach.at}] is out of reach (${dist(root, reach.at).toFixed(1)} > ${l1 + l2})`);
      const mid = reach.bend ? solveMid(root, reach.at, l1, l2, reach.bend).mid : anatomical(kind, root, reach.at, l1, l2, facing);
      return [mid, reach.at];
    }
    if (a1 === undefined || a2 === undefined) {
      if (two) return undefined;
      throw new Error(`"${k.label}": give ${kind === 'arm' ? 'upperArm and forearm' : 'thigh and shin'}${sfx} (or a reach)`);
    }
    const mid = at(root, a1, l1);
    return [mid, at(mid, a2, l2)];
  };
  const arm = limb('arm', false)!, leg = limb('leg', false)!, arm2 = limb('arm', true), leg2 = limb('leg', true);
  const key: ArtKey = { label: k.label, sh: r2(sh), hip: r2(hip), el: r2(arm[0]), ha: r2(arm[1]), kn: r2(leg[0]), ft: r2(leg[1]) };
  if (arm2) { key.el2 = r2(arm2[0]); key.ha2 = r2(arm2[1]); }
  if (leg2) { key.kn2 = r2(leg2[0]); key.ft2 = r2(leg2[1]); }
  if (k.neck !== undefined) key.hd = r2(at(sh, k.neck, BONES.neck));
  if (k.foot !== undefined) key.to = r2(at(leg[1], k.foot, BONES.foot));
  if (k.foot2 !== undefined) { const f2 = leg2?.[1] ?? leg[1]; key.to2 = r2(at(f2, k.foot2, BONES.foot)); }
  if (k.pass) key.pass = true;
  if (k.contacts) key.contacts = k.contacts;
  if (k.scale) key.scale = k.scale;
  return key;
}

export const buildKeys = (s: Spec) => s.keys.map((k) => buildKey(k, s.view, s.facing));
