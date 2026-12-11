import { cross, dist, dot, jointOf, keyPose, poseAt, sub, turn, type Limb, type Pt, type Skeleton } from './art-pose';
import { BENCH_TOP, BONES, FLOOR_Y, FRONT, GRID, JOINT_R, type Bone } from './art-style';
import { captionSpot, gearAnchor, gearReach } from './art-shapes';
import type { ArtData, ArtJoint, Exercise } from './types';

// The automated style checks for one picture (docs/art-style.md → "What the checks enforce").
// Run for every shared/art file by shared/art.test.ts (npm test / npm run check), and printed on
// each review sheet. Each problem is one plain sentence naming the keyframe and the joint.

const BONE_TOL = 0.03; // ±3%
const CONTACT_TOL = 1.5; // grid units
const GRID_MARGIN = 0.5;
const MIN_JOINT_ANGLE = 22; // degrees inside an elbow or knee (a full curl or deep squat is ~30–40°)
const MAX_HYPEREXTEND = 8; // degrees past straight
const SAMPLES = 48; // frames checked through one loop
const GEAR_OFFSET_MAX = 3;

const deg = (r: number) => (r * 180) / Math.PI;
/** Signed bend at the middle joint, degrees: 0 = straight; the sign says which way it folds. */
const bend = (l: Limb) => { const a = sub(l.mid, l.root), b = sub(l.end, l.mid); return deg(Math.atan2(cross(a, b), dot(a, b))); };

function boneChecks(art: ArtData, s: Skeleton, where: string, keyScale: Record<string, number> = {}): string[] {
  const out: string[] = [];
  const want = (b: Bone, side = '') => BONES[b] * (keyScale[b + side] ?? (art.foreshorten as Partial<Record<Bone, number>> | undefined)?.[b] ?? 1);
  const check = (b: Bone, got: number, what: string, side = '') => {
    const w = want(b, side);
    if (Math.abs(got - w) > w * BONE_TOL) out.push(`${where}: ${what} is ${got.toFixed(1)} long; the style says ${w.toFixed(1)} (±3%).`);
  };
  check('torso', dist(s.sh, s.hip), 'the torso (sh → hip)');
  if (dist(s.hd, s.sh) > 0) { const n = dist(s.hd, s.sh); if (Math.abs(n - BONES.neck) > BONES.neck * 0.08) out.push(`${where}: the head (hd) is ${n.toFixed(1)} from the shoulder; the style says ${BONES.neck}.`); }
  for (const [l, side] of [[s.arm, ''], [s.arm2, '2']] as const) {
    check('upperArm', dist(l.root, l.mid), `the upper arm (sh → el${side})`, side);
    check('forearm', dist(l.mid, l.end), `the forearm (el${side} → ha${side})`, side);
  }
  for (const [l, side] of [[s.leg, ''], [s.leg2, '2']] as const) {
    check('thigh', dist(l.root, l.mid), `the thigh (hip → kn${side})`, side);
    check('shin', dist(l.mid, l.end), `the shin (kn${side} → ft${side})`, side);
    if (l.toe) {
      const got = dist(l.end, l.toe), w = art.view === 'front' ? FRONT.foot : BONES.foot;
      if (Math.abs(got - w) > w * 0.08) out.push(`${where}: the foot (ft${side} → to${side}) is ${got.toFixed(1)} long; the style says ${w} (${art.view} view).`);
    }
  }
  return out;
}

/** How far past fully pointed toes an ankle may look (degrees): a little, for the drawing's sake. */
const MAX_POINT = 15;

function rangeChecks(art: ArtData, s: Skeleton, where: string): string[] {
  const out: string[] = [];
  for (const [l, name, kind] of [[s.arm, 'el', 'elbow'], [s.arm2, 'el2', 'elbow'], [s.leg, 'kn', 'knee'], [s.leg2, 'kn2', 'knee']] as const) {
    const b = bend(l);
    if (180 - Math.abs(b) < MIN_JOINT_ANGLE) out.push(`${where}: the ${kind} (${name}) folds tighter than ${MIN_JOINT_ANGLE}°.`);
    if (art.view === 'side') {
      // Knees fold so the shin goes behind the body; elbows so the forearm comes forward.
      // That's a fixed turning direction for a figure facing a given way, in any orientation.
      const backwards = kind === 'knee' ? b * art.facing < -MAX_HYPEREXTEND : b * art.facing > MAX_HYPEREXTEND;
      if (backwards) out.push(`${where}: the ${kind} (${name}) bends backwards.`);
    }
  }
  if (art.view === 'side') {
    // Ankles: fully pointed toes continue the shin's line; they can't curl further back than that
    // (Annie: "ankles are not hinging correctly"). The other way, toes tucked under (a lunge's back
    // foot, a plank) bend at the toe joint, which the one-piece foot shows as the ankle: allowed.
    for (const [l, name] of [[s.leg, 'ft'], [s.leg2, 'ft2']] as const) {
      if (!l.toe) continue;
      const a = sub(l.end, l.mid), t = sub(l.toe, l.end);
      const rel = deg(Math.atan2(cross(a, t), dot(a, t))) * art.facing;
      if (rel > MAX_POINT) out.push(`${where}: the ankle (${name}) bends ${rel.toFixed(0)}° past pointed toes.`);
    }
  }
  if (art.view === 'front' && s.corners) {
    // Knees mustn't cave in towards the middle (no knock-knees): measured across the picture, so a
    // knee raised toward the viewer while the torso leans (a seated twist) doesn't count as caving.
    for (const [l, name] of [[s.leg, 'kn'], [s.leg2, 'kn2']] as const) {
      const side = Math.sign(l.root[0] - s.hip[0]);
      const dy = l.end[1] - l.root[1];
      if (!side || Math.abs(dy) < 1) continue;
      const lineX = l.root[0] + ((l.mid[1] - l.root[1]) / dy) * (l.end[0] - l.root[0]);
      if ((l.mid[0] - lineX) * side < -2) out.push(`${where}: the knee (${name}) caves inwards.`);
    }
  }
  return out;
}

const ALL: ArtJoint[] = ['hd', 'sh', 'hip', 'el', 'ha', 'kn', 'ft', 'to', 'el2', 'ha2', 'kn2', 'ft2', 'to2'];

function placeChecks(art: ArtData, s: Skeleton, where: string): string[] {
  const out: string[] = [];
  for (const j of ALL) {
    const p = jointOf(s, j), r = JOINT_R[j] ?? 3;
    if (p[0] - r < -GRID_MARGIN || p[0] + r > GRID.w + GRID_MARGIN || p[1] - r < -GRID_MARGIN) out.push(`${where}: ${j} goes outside the 120 × 112 grid.`);
    if (p[1] + r > FLOOR_Y + CONTACT_TOL) out.push(`${where}: ${j} goes through the floor.`);
  }
  art.gear.forEach((g, i) => {
    const p = gearAnchor(art, s, g), r = gearReach(g);
    if (p[0] - r < -GRID_MARGIN || p[0] + r > GRID.w + GRID_MARGIN || p[1] - r < -GRID_MARGIN) out.push(`${where}: the ${g.item} (gear ${i + 1}) goes outside the grid.`);
  });
  return out;
}

function contactChecks(art: ArtData, s: Skeleton, contacts: string[], where: string): string[] {
  const out: string[] = [];
  const bench = art.props.find((p) => p.item === 'bench');
  const wall = art.props.find((p) => p.item === 'wall');
  for (const c of contacts) {
    const [j, surface = 'floor'] = c.split('@') as [ArtJoint, string];
    const p = jointOf(s, j), r = JOINT_R[j] ?? 3;
    if (surface === 'floor') {
      if (Math.abs(p[1] + r - FLOOR_Y) > CONTACT_TOL) out.push(`${where}: ${j} should touch the floor (y ≈ ${(FLOOR_Y - r).toFixed(1)}), but is at y ${p[1].toFixed(1)}.`);
    } else if (surface === 'bench') {
      if (!bench || bench.item !== 'bench') { out.push(`${where}: ${j}@bench, but there's no bench.`); continue; }
      if (Math.abs(p[1] + r - BENCH_TOP) > CONTACT_TOL || p[0] < bench.x1 - 1 || p[0] > bench.x2 + 1) out.push(`${where}: ${j} should rest on the bench pad (y ≈ ${(BENCH_TOP - r).toFixed(1)}).`);
    } else if (surface === 'wall') {
      if (!wall || wall.item !== 'wall') { out.push(`${where}: ${j}@wall, but there's no wall.`); continue; }
      const gap = Math.abs(p[0] - wall.x) - 2 - r;
      if (Math.abs(gap) > CONTACT_TOL) out.push(`${where}: ${j} should touch the wall (x ≈ ${(wall.x + Math.sign(p[0] - wall.x) * (2 + r)).toFixed(1)}).`);
    }
  }
  return out;
}

const EQUIP: Record<string, (a: ArtData) => boolean> = {
  Dumbbells: (a) => a.gear.some((g) => g.item === 'dumbbell'),
  Kettlebell: (a) => a.gear.some((g) => g.item === 'kettlebell'),
  Bench: (a) => a.props.some((p) => p.item === 'bench'),
  Wall: (a) => a.props.some((p) => p.item === 'wall'),
  Mat: (a) => a.props.some((p) => p.item === 'mat'),
  Bodyweight: () => true,
  'Med Ball': (a) => a.gear.some((g) => g.item === 'medball'),
  TRX: (a) => a.gear.some((g) => g.item === 'trx'),
  'Battle Rope': (a) => a.gear.some((g) => g.item === 'rope'),
  'Jump Rope': (a) => a.gear.some((g) => g.item === 'jumprope'),
  Bike: (a) => a.props.some((p) => p.item === 'bike'),
};

/** Every problem with one picture. Empty = it meets the style guide's automated rules. */
export function checkArt(art: ArtData, bank: Pick<Exercise, 'id' | 'equipment' | 'equipmentEither'>[]): string[] {
  const out: string[] = [];
  const e = bank.find((x) => x.id === art.exerciseId);
  if (art.exerciseId.startsWith('block-')) {
    // A block item's picture (Run, Farmer Carry): no bank entry; it must name its items.
    if (!art.blockItems?.length) out.push('A block- picture must list the block items it shows (blockItems).');
  } else if (!e) out.push(`No exercise "${art.exerciseId}" in Annie's bank.`);
  else {
    const shown = e.equipment.filter((q) => EQUIP[q]?.(art));
    if (e.equipmentEither) { if (!shown.length) out.push(`Annie lists ${e.equipment.join(' / ')}; the picture shows none of them.`); }
    else for (const q of e.equipment) if (!EQUIP[q]?.(art)) out.push(`Annie lists ${q} for this move; the picture doesn't show it.`);
  }
  if (art.alternate === art.exerciseId) out.push('"alternate" names this picture itself.');
  if (art.alternate && !art.alternate.startsWith('block-')) out.push('"alternate" is the other choice\'s block- picture (Run, Jump Rope).');
  if (art.caption && !captionSpot(art).clear) out.push(`The caption "${art.caption}" has no clear spot: the figure crosses every corner. Shorten it.`);
  art.gear.forEach((g, i) => {
    if (Array.isArray(g.angle) && g.angle.length !== art.keys.length) out.push(`Gear ${i + 1}: give one angle per keyframe (${art.keys.length}).`);
    if (g.offset && Math.hypot(g.offset[0], g.offset[1]) > GEAR_OFFSET_MAX) out.push(`Gear ${i + 1}: the ${g.item} is nudged more than ${GEAR_OFFSET_MAX} away from the ${g.at} holding it.`);
    if (g.item !== 'dumbbell' && g.show) out.push(`Gear ${i + 1}: "show" is for dumbbells only.`);
    if ((g.item === 'trx' || g.item === 'rope') && !g.anchor) out.push(`Gear ${i + 1}: a ${g.item === 'trx' ? 'TRX strap' : 'rope'} needs its "anchor" point.`);
    if (g.anchor && g.item !== 'trx' && g.item !== 'rope' && g.item !== 'legext') out.push(`Gear ${i + 1}: "anchor" is for a TRX strap, a rope or a leg-extension lever.`);
    if (g.item === 'legext' && (!g.anchor || g.at !== 'ft')) out.push(`Gear ${i + 1}: a leg-extension attachment sits on the shins ("at": "ft") and needs its pivot ("anchor").`);
    if (g.at === 'ft' && g.item !== 'legext') out.push(`Gear ${i + 1}: only the leg-extension pad sits at the foot.`);
    if (g.anchor && (g.anchor[0] < 2 || g.anchor[0] > GRID.w - 2 || g.anchor[1] < 2 || g.anchor[1] > FLOOR_Y)) out.push(`Gear ${i + 1}: the anchor is outside the picture.`);
    const angles = Array.isArray(g.angle) ? g.angle : g.angle === undefined ? [] : [g.angle];
    if (angles.some((x) => x < -180 || x > 180)) out.push(`Gear ${i + 1}: write angles between -180 and 180 (the motion turns the short way round anyway).`);
    if (g.along !== undefined && g.at !== 'ha' && g.at !== 'ha2') out.push(`Gear ${i + 1}: "along" is for equipment held in a hand.`);
    if (g.points && g.item !== 'medball' && g.item !== 'jumprope') out.push(`Gear ${i + 1}: "points" is for a med ball or a jump rope.`);
    if (g.points && g.points.length !== art.keys.length) out.push(`Gear ${i + 1}: give one point per keyframe (${art.keys.length}); null where the med ball is in the hands.`);
    if (g.item === 'jumprope' && (!g.points || g.points.some((p) => !p))) out.push(`Gear ${i + 1}: a jump rope needs the far point of its loop in every keyframe ("points").`);
    if (g.item === 'jumprope' && g.at !== 'ha' && g.at !== 'ha2') out.push(`Gear ${i + 1}: a jump rope is held in the hands (at "ha").`);
    for (const p of g.points ?? []) if (p && (p[0] < 2 || p[0] > GRID.w - 2 || p[1] < 2 || p[1] > FLOOR_Y)) out.push(`Gear ${i + 1}: a point is outside the picture.`);
  });
  art.keys.forEach((k, i) => {
    const where = `Keyframe ${i + 1} "${k.label}"`;
    const s = keyPose(art, i);
    out.push(...boneChecks(art, s, where, k.scale as Record<string, number> | undefined), ...rangeChecks(art, s, where), ...placeChecks(art, s, where));
    const contacts = k.contacts ?? art.contacts;
    if (!contacts.length && !k.contacts) out.push(`${where}: nothing touches the floor. List the contacts, or give this keyframe "contacts": [] if it's in the air.`);
    out.push(...contactChecks(art, s, contacts, where));
    // Consecutive keyframes (as the loop plays them): no bone may turn more than 150°.
    const wraps = art.loop === 'cycle' || art.keys.length === 2;
    if (art.keys.length > 1 && (wraps || i + 1 < art.keys.length)) {
      const t = keyPose(art, (i + 1) % art.keys.length);
      const pairs: [Pt, Pt, Pt, Pt, string][] = [[s.hip, s.sh, t.hip, t.sh, 'torso'], [s.arm.root, s.arm.end, t.arm.root, t.arm.end, 'arm'], [s.leg.root, s.leg.end, t.leg.root, t.leg.end, 'leg']];
      for (const [a0, a1, b0, b1, what] of pairs) {
        const d = Math.abs(deg(turn(Math.atan2(a1[1] - a0[1], a1[0] - a0[0]), Math.atan2(b1[1] - b0[1], b1[0] - b0[0]))));
        if (d > 150) out.push(`${where} → next: the ${what} turns ${d.toFixed(0)}°; add a keyframe in between.`);
      }
      // A dumbbell turns WITH the hand. Flipped end for end between keyframes it looks the same in
      // each still, but in motion it spins half a turn inside the fist (Annie: "not rotating naturally").
      art.gear.forEach((g, j) => {
        if (g.item !== 'dumbbell' || g.show === 'end' || (g.at !== 'ha' && g.at !== 'ha2')) return;
        const fa = (x: Skeleton) => { const l = g.at === 'ha' ? x.arm : x.arm2; return Math.atan2(l.end[1] - l.mid[1], l.end[0] - l.mid[0]); };
        const rel = (x: Skeleton) => (x.gearAngles[j]! * Math.PI) / 180 - fa(x);
        const d = Math.abs(deg(turn(rel(s), rel(t))));
        if (d > 150) out.push(`${where} → next: dumbbell ${j + 1} turns ${d.toFixed(0)}° in the hand (flipped end for end); keep the same angle to the forearm.`);
      });
    }
  });
  // The motion in between: sample the loop.
  const seen = new Set(out);
  for (let i = 0; i < SAMPLES; i++) {
    const s = poseAt(art, i / SAMPLES);
    for (const p of [...rangeChecks(art, s, 'In motion'), ...placeChecks(art, s, 'In motion')]) if (!seen.has(p)) { seen.add(p); out.push(p); }
  }
  return out;
}

/** Bone lengths of every keyframe, for the review sheet's table. */
export function boneTable(art: ArtData): Record<string, number[]> {
  const rows: Record<string, number[]> = { torso: [], upperArm: [], forearm: [], thigh: [], shin: [] };
  art.keys.forEach((_, i) => {
    const s = keyPose(art, i);
    rows.torso!.push(dist(s.sh, s.hip));
    rows.upperArm!.push(dist(s.arm.root, s.arm.mid));
    rows.forearm!.push(dist(s.arm.mid, s.arm.end));
    rows.thigh!.push(dist(s.leg.root, s.leg.mid));
    rows.shin!.push(dist(s.leg.mid, s.leg.end));
  });
  return rows;
}

