import { BENCH_PAD, BENCH_TOP, BIKE, FLOOR_Y, FRONT, GEAR, GRID, HAND_R, HEAD_R, JOINT_DOT_R, PAINT, STROKE, type Paint } from './art-style';
import { add, jointOf, mul, poseAt, sub, unit, type Limb, type Pt, type Skeleton } from './art-pose';
import type { ArtData, ArtGear, ArtProp } from './types';

// The one drawing routine. A skeleton becomes a flat list of simple shapes; React (src/ui/Art.tsx)
// and the review sheets (scripts/art-review.ts) both draw that list, so they can't disagree.
// Layers, back to front: floor and props → far-side gear → far leg → far arm → torso and head →
// near leg → near arm (each with a thin halo) → joint dots → near-side gear → caption.

export type Shape =
  | { k: 'line'; pts: Pt[]; paint: Paint; w: number }
  | { k: 'circle'; c: Pt; r: number; paint: Paint }
  | { k: 'rect'; x: number; y: number; w: number; h: number; rx: number; paint: Paint; t?: string }
  | { k: 'poly'; pts: Pt[]; paint: Paint; w: number }
  | { k: 'arc'; d: string; paint: Paint; w: number; t?: string }
  | { k: 'text'; x: number; y: number; text: string; paint: Paint; end?: boolean; mid?: boolean };

const r2 = (n: number) => Math.round(n * 100) / 100;
const tf = (at: Pt, deg: number) => `translate(${r2(at[0])} ${r2(at[1])}) rotate(${r2(deg)})`;

function propShapes(p: ArtProp): Shape[] {
  switch (p.item) {
    case 'mat': return [{ k: 'rect', x: p.x1, y: FLOOR_Y - 1, w: p.x2 - p.x1, h: 4, rx: 1.8, paint: 'mat' }];
    case 'wall': return [{ k: 'rect', x: p.x - 2, y: 6, w: 4, h: FLOOR_Y - 6, rx: 1.5, paint: 'prop' }];
    case 'bench': {
      const out: Shape[] = [
        { k: 'rect', x: p.x1, y: BENCH_TOP, w: p.x2 - p.x1, h: BENCH_PAD, rx: 2, paint: 'prop' },
        { k: 'rect', x: p.x1 + 4, y: BENCH_TOP + BENCH_PAD - 1, w: 3, h: FLOOR_Y - BENCH_TOP - BENCH_PAD + 1, rx: 1, paint: 'prop' },
        { k: 'rect', x: p.x2 - 7, y: BENCH_TOP + BENCH_PAD - 1, w: 3, h: FLOOR_Y - BENCH_TOP - BENCH_PAD + 1, rx: 1, paint: 'prop' },
      ];
      if (p.incline) {
        // The back rest hinges up from one end of the seat.
        const hinge: Pt = [p.incline.at === 'left' ? p.x1 + 2 : p.x2 - 2, BENCH_TOP + BENCH_PAD / 2];
        const deg = p.incline.at === 'left' ? -(180 - p.incline.deg) : -p.incline.deg;
        out.push({ k: 'rect', x: 0, y: -BENCH_PAD / 2, w: p.incline.length, h: BENCH_PAD, rx: 2, paint: 'prop', t: tf(hinge, deg) });
      }
      return out;
    }
    case 'bike': {
      // A stationary bike, drawn behind the rider: floor bar, seat post and seat, flywheel, crank hub,
      // front post and handlebar. Mirrored for a rider facing left.
      const f = p.facing ?? 1, X = (dx: number) => p.x + dx * f, cy = BIKE.crankY;
      const seat: Pt = [X(BIKE.seat[0]), BIKE.seat[1]], bar: Pt = [X(BIKE.bar[0]), BIKE.bar[1]], fly: Pt = [X(BIKE.flywheel[0]), BIKE.flywheel[1]];
      const b0 = X(BIKE.base[0]), b1 = X(BIKE.base[1]);
      return [
        { k: 'rect', x: Math.min(b0, b1), y: FLOOR_Y - 3, w: Math.abs(b1 - b0), h: 3, rx: 1.5, paint: 'prop' },
        { k: 'line', pts: [[X(-20), FLOOR_Y - 2], [seat[0], seat[1] + 2]], paint: 'prop', w: 2.6 },
        { k: 'line', pts: [[X(-18.5), 84], [p.x, cy], fly], paint: 'prop', w: 2.6 },
        { k: 'line', pts: [[X(27), FLOOR_Y - 2], [bar[0] - 1.5 * f, bar[1] + 1.5]], paint: 'prop', w: 2.6 },
        { k: 'circle', c: fly, r: BIKE.flywheelR, paint: 'prop' },
        { k: 'circle', c: fly, r: 2, paint: 'halo' },
        { k: 'circle', c: [p.x, cy], r: 2.4, paint: 'prop' },
        { k: 'rect', x: seat[0] - BIKE.seatW / 2, y: seat[1], w: BIKE.seatW, h: 3, rx: 1.5, paint: 'prop' },
        { k: 'rect', x: bar[0] - 3.5, y: bar[1] - 1.2, w: 7, h: 2.4, rx: 1.2, paint: 'prop' },
      ];
    }
  }
}

/**
 * Where a piece of equipment is drawn. In a hand: at the hand. On the hips ("hip"): resting on the
 * front of the hip crease. Across the shoulders ("sh"): resting on the upper back. Plus `offset`.
 */
export function gearAnchor(art: ArtData, s: Skeleton, g: ArtGear): Pt {
  const held = heldAt(art, s, g);
  // A med ball slammed onto the floor: on its spot, or on its way between the hands and the spot.
  const sp = g.item === 'medball' ? s.gearPoints?.[art.gear.indexOf(g)] : null;
  return sp ? add(held, mul(sub(sp.p, held), sp.w)) : held;
}

function heldAt(art: ArtData, s: Skeleton, g: ArtGear): Pt {
  const off = (g.offset as Pt | undefined) ?? [0, 0];
  const j = jointOf(s, g.at);
  if (g.at === 'ft') {
    // The leg-extension pad sits on the front of the shin, just above the ankle.
    const u = unit(sub(s.leg.end, s.leg.mid)), front: Pt = mul([u[1], -u[0]], art.facing);
    return add(add(add(j, mul(u, -1.5)), mul(front, GEAR.legext.front)), off);
  }
  if (g.at === 'ha' || g.at === 'ha2') {
    const fore = g.at === 'ha' ? s.arm : s.arm2;
    return add(add(j, mul(unit(sub(fore.mid, fore.end)), g.along ?? 0)), off);
  }
  const u = unit(sub(s.sh, s.hip));
  const front: Pt = mul([-u[1], u[0]], art.facing);
  const r = g.item === 'kettlebell' ? GEAR.kettlebell.bellR : g.item === 'medball' ? GEAR.medball.r : g.show === 'end' ? GEAR.dumbbell.endR : GEAR.dumbbell.plateH / 2;
  const out = STROKE.torso / 2 + r - 0.8;
  return add(add(j, mul(g.at === 'hip' ? front : mul(front, -1), out)), off);
}

/** The equipment library: drawn here once, reused by every picture. Local origin = the hand. */
export function gearShapes(g: ArtGear, at: Pt, deg: number, rope?: { to: Pt; apex: Pt }): Shape[] {
  const t = tf(at, deg);
  if (g.item === 'legext') {
    // A bench's leg-extension attachment: a lever from the pivot (anchor) to the pad on the shins, the
    // roller pad, and a weight plate on the horn behind it.
    const L = GEAR.legext, pivot = (g.anchor as Pt | undefined) ?? at;
    return [
      { k: 'line', pts: [pivot, at], paint: 'prop', w: L.lever },
      { k: 'circle', c: pivot, r: L.pivotR, paint: 'prop' },
      { k: 'circle', c: at, r: L.plateR, paint: 'iron' },
      { k: 'circle', c: at, r: L.rollerR, paint: 'halo' },
    ];
  }
  if (g.item === 'jumprope') {
    // A jump rope from one hand, through the far point of its loop (over the head, under the feet), to the other.
    if (!rope) return [];
    const mid: Pt = mul(add(at, rope.to), 0.5), c = sub(mul(rope.apex, 2), mid);
    return [{ k: 'arc', d: `M${r2(at[0])} ${r2(at[1])}Q${r2(c[0])} ${r2(c[1])} ${r2(rope.to[0])} ${r2(rope.to[1])}`, paint: 'iron', w: GEAR.jumprope.w }];
  }
  if (g.item === 'medball') {
    // A ball held in both hands, centered between them (place it with `offset`), with a seam line.
    const m = GEAR.medball;
    return [{ k: 'circle', c: at, r: m.r, paint: 'iron' }, { k: 'arc', d: `M${-m.r * 0.72} ${-m.r * 0.3}Q0 ${m.r * 0.55} ${m.r * 0.72} ${-m.r * 0.3}`, paint: 'halo', w: m.seam, t: tf(at, deg) }];
  }
  if (g.item === 'trx') {
    // A strap from the hand up to its anchor, a small handle in the hand, and the anchor point.
    const s = GEAR.strap;
    const anchor = (g.anchor as Pt | undefined) ?? [at[0], 8];
    const u = unit(sub(anchor, at));
    return [
      { k: 'line', pts: [at, anchor], paint: 'prop', w: s.w },
      { k: 'circle', c: anchor, r: s.anchorR, paint: 'prop' },
      { k: 'rect', x: -s.handleL / 2, y: -s.handleW / 2, w: s.handleL, h: s.handleW, rx: s.handleW / 2, paint: 'iron', t: tf(at, (Math.atan2(u[1], u[0]) * 180) / Math.PI + 90) },
    ];
  }
  if (g.item === 'rope') {
    // A battle rope from the hand to where it's tied down, in waves.
    const r = GEAR.rope;
    const anchor = (g.anchor as Pt | undefined) ?? [at[0] + 40, 104];
    const d = sub(anchor, at), len = Math.hypot(d[0], d[1]), u = unit(d), n: Pt = [-u[1], u[0]];
    const pts: Pt[] = Array.from({ length: 25 }, (_, i) => {
      const f = i / 24, a = Math.sin(f * Math.PI * 2 * r.waves) * r.amp * Math.min(1, f * 4) * Math.min(1, (1 - f) * 4);
      return add(add(at, mul(u, f * len)), mul(n, a));
    });
    return [{ k: 'line', pts, paint: 'iron', w: r.w }];
  }
  if (g.item === 'dumbbell') {
    const d = GEAR.dumbbell;
    if (g.show === 'end') {
      // Seen end-on (the bar points at the viewer): a plate with a hub.
      return [{ k: 'circle', c: at, r: d.endR, paint: 'iron' }, { k: 'circle', c: at, r: d.hubR, paint: 'halo' }];
    }
    return [
      { k: 'rect', x: -d.bar / 2, y: -d.barW / 2, w: d.bar, h: d.barW, rx: d.barW / 2, paint: 'iron', t },
      { k: 'rect', x: -d.bar / 2 - d.plateW / 2, y: -d.plateH / 2, w: d.plateW, h: d.plateH, rx: 1.4, paint: 'iron', t },
      { k: 'rect', x: d.bar / 2 - d.plateW / 2, y: -d.plateH / 2, w: d.plateW, h: d.plateH, rx: 1.4, paint: 'iron', t },
    ];
  }
  const k = GEAR.kettlebell;
  const hw = k.handleW / 2;
  return [
    { k: 'arc', d: `M${-hw} ${k.drop - k.bellR + 1.5}C${-hw} -2 ${hw} -2 ${hw} ${k.drop - k.bellR + 1.5}`, paint: 'iron', w: 2.2, t },
    { k: 'rect', x: -k.bellR, y: k.drop - k.bellR, w: k.bellR * 2, h: k.bellR * 2, rx: k.bellR, paint: 'iron', t },
    { k: 'rect', x: -k.bellR * 0.7, y: k.drop + k.bellR - 1.8, w: k.bellR * 1.4, h: 2.2, rx: 0.8, paint: 'iron', t },
  ];
}

/** How far a piece of equipment reaches from its joint (for the grid check). */
export function gearReach(g: ArtGear): number {
  if (g.item === 'kettlebell') return GEAR.kettlebell.drop + GEAR.kettlebell.bellR + 0.5;
  if (g.item === 'medball') return GEAR.medball.r;
  if (g.item === 'jumprope') return 1;
  if (g.item === 'legext') return GEAR.legext.plateR;
  if (g.item === 'trx' || g.item === 'rope') return GEAR.strap.handleL / 2; // the strap or rope runs to a fixed anchor inside the grid
  return g.show === 'end' ? GEAR.dumbbell.endR : Math.hypot(GEAR.dumbbell.bar / 2 + GEAR.dumbbell.plateW / 2, GEAR.dumbbell.plateH / 2);
}

function legShapes(l: Limb, paint: Paint, halo: boolean): Shape[] {
  const seg: Shape[] = [
    { k: 'line', pts: [l.root, l.mid], paint, w: STROKE.thigh },
    { k: 'line', pts: [l.mid, l.end], paint, w: STROKE.shin },
    ...(l.toe ? [{ k: 'line', pts: [l.end, l.toe], paint, w: STROKE.foot } as Shape] : []),
  ];
  return halo ? [...seg.map((s) => ({ ...s, paint: 'halo' as Paint, w: (s as { w: number }).w + STROKE.halo * 2 })), ...seg] : seg;
}
function armShapes(l: Limb, paint: Paint, halo: boolean): Shape[] {
  const seg: Shape[] = [
    { k: 'line', pts: [l.root, l.mid], paint, w: STROKE.upperArm },
    { k: 'line', pts: [l.mid, l.end], paint, w: STROKE.forearm },
    { k: 'circle', c: l.end, r: HAND_R, paint },
  ];
  if (!halo) return seg;
  const ring: Shape[] = seg.map((s) => (s.k === 'circle' ? { ...s, paint: 'halo', r: s.r + STROKE.halo } : { ...(s as Extract<Shape, { k: 'line' }>), paint: 'halo', w: (s as { w: number }).w + STROKE.halo * 2 }));
  return [...ring, ...seg];
}

const NEAR_JOINTS = new Set(['ha', 'hip', 'sh']);

/**
 * Where a caption goes: centered above the figure (Luke, Dec 7 2026) if the figure never enters that
 * spot during the loop, else the first clear one of top-left, top-right, then mid-height left and right.
 */
type CaptionSpot = { x: number; y: number; end: boolean; mid: boolean; clear: boolean };
const captionCache = new WeakMap<ArtData, CaptionSpot>();
export function captionSpot(art: ArtData): CaptionSpot {
  const hit = captionCache.get(art);
  if (hit) return hit;
  const width = (art.caption?.length ?? 0) * 3.4 + 2; // ≈ the text width at font-size 6.5
  const frames = Array.from({ length: 24 }, (_, i) => {
    const s = poseAt(art, i / 24);
    return [[s.hd, HEAD_R], [s.sh, 6], [s.hip, 6], ...[s.arm, s.arm2, s.leg, s.leg2].flatMap((l) => [[l.mid, 4], [l.end, 4]] as [Pt, number][]), ...art.gear.map((g) => [gearAnchor(art, s, g), gearReach(g)] as [Pt, number])] as [Pt, number][];
  });
  // The figure's horizontal middle over the whole loop, kept far enough in that the text fits the grid.
  let x0 = Infinity, x1 = -Infinity;
  for (const pts of frames) for (const [p, r] of pts) { x0 = Math.min(x0, p[0] - r); x1 = Math.max(x1, p[0] + r); }
  const cx = Math.min(Math.max((x0 + x1) / 2, width / 2 + 2), GRID.w - width / 2 - 2);
  const spots = [{ x: cx, y: 9, end: false, mid: true }, { x: 4, y: 9, end: false, mid: false }, { x: GRID.w - 4, y: 9, end: true, mid: false }, { x: 4, y: 46, end: false, mid: false }, { x: GRID.w - 4, y: 46, end: true, mid: false }];
  const clear = spots.map(() => true);
  for (const pts of frames) {
    spots.forEach((spot, k) => {
      const a = spot.mid ? spot.x - width / 2 : spot.end ? spot.x - width : spot.x, b = spot.mid ? spot.x + width / 2 : spot.end ? spot.x : spot.x + width;
      for (const [p, r] of pts) if (p[1] + r > spot.y - 8 && p[1] - r < spot.y + 2 && p[0] + r > a && p[0] - r < b) clear[k] = false;
    });
  }
  const k = clear.indexOf(true);
  const spot = { ...(spots[k] ?? spots[1]!), clear: k >= 0 };
  captionCache.set(art, spot);
  return spot;
}

/** Equipment gets the same thin light outline as near limbs, so it reads against the body. */
function withHalo(shapes: Shape[]): Shape[] {
  const h = STROKE.halo;
  const ring = shapes.flatMap((s): Shape[] => {
    if (s.k === 'rect') return [{ ...s, x: s.x - h, y: s.y - h, w: s.w + 2 * h, h: s.h + 2 * h, rx: s.rx + h, paint: 'halo' }];
    if (s.k === 'circle' && s.paint !== 'halo') return [{ ...s, r: s.r + h, paint: 'halo' }];
    if (s.k === 'arc') return [{ ...s, w: s.w + 2 * h, paint: 'halo' }];
    return [];
  });
  return [...ring, ...shapes];
}

/** Everything to draw for one pose of a picture. `small`: a thumbnail under SMALL_PX (no joint dots). */
/** `small`: under SMALL_PX, no joint dots. `caption`: off for small pictures and cropped thumbnails (see Art.tsx). */
export function shapesFor(art: ArtData, s: Skeleton, small = false, caption = !small): Shape[] {
  const out: Shape[] = [{ k: 'line', pts: [[6, FLOOR_Y + STROKE.floor / 2], [GRID.w - 6, FLOOR_Y + STROKE.floor / 2]], paint: 'floor', w: STROKE.floor }];
  for (const p of art.props) out.push(...propShapes(p));
  // A far-hand item is behind the body from the side; face-on both hands are beside it, so it's drawn in front.
  const gear = art.gear.map((g, i) => {
    const sp = s.gearPoints?.[i];
    const rope = g.item === 'jumprope' && sp ? { to: g.at === 'ha2' ? s.arm.end : s.arm2.end, apex: sp.p } : undefined;
    return { g, at: gearAnchor(art, s, g), deg: s.gearAngles[i] ?? 0, rope, behind: g.behind ?? (s.view === 'side' && !NEAR_JOINTS.has(g.at)) };
  });
  for (const x of gear.filter((x) => x.behind)) out.push(...withHalo(gearShapes(x.g, x.at, x.deg, x.rope)));
  // Far side (sage), behind the body. Face-on with both sides doing the same thing (jumping jacks),
  // both sides are the working side: drawn in forest, in front, below.
  const twin = s.view === 'front' && art.sides === 'both';
  // Side view: the far limbs are behind the body. Face-on, both sides are beside it (drawn below).
  if (s.view === 'side') { if (!(art.light ?? []).includes('leg2')) out.push(...legShapes(s.leg2, 'far', false)); if (!(art.light ?? []).includes('arm2')) out.push(...armShapes(s.arm2, 'far', false)); }
  // Supporting limbs (art.light) are drawn light and behind the body, so the working limbs stand out.
  const light = new Set(art.light ?? []);
  if (light.has('leg2')) out.push(...legShapes(s.leg2, 'far', false));
  if (light.has('leg')) out.push(...legShapes(s.leg, 'far', false));
  if (light.has('arm2')) out.push(...armShapes(s.arm2, 'far', false));
  if (light.has('arm')) out.push(...armShapes(s.arm, 'far', false));
  // A near limb that passes behind the body (art.behind) is drawn here, still forest with its halo.
  // "back-leg" is whichever leg is stepping back now: near drawn first, or last (so the far one is behind it).
  const back = new Set(art.behind ?? []);
  const eitherLeg = back.has('back-leg');
  if (eitherLeg && s.leg.end[1] < s.leg2.end[1]) back.add('leg');
  if (back.has('leg')) out.push(...legShapes(s.leg, 'near', true));
  if (back.has('arm')) out.push(...armShapes(s.arm, 'near', true));
  // Torso and head.
  if (s.view === 'side' || !s.corners) out.push({ k: 'line', pts: [s.sh, s.hip], paint: 'near', w: STROKE.torso });
  else out.push({ k: 'poly', pts: [s.corners.shA, s.corners.shB, s.corners.hipB, s.corners.hipA], paint: 'near', w: FRONT.outline });
  // An arm drawn behind the body passes behind the head: outline the head so the two don't merge.
  if (back.has('arm')) out.push({ k: 'circle', c: s.hd, r: HEAD_R + STROKE.halo, paint: 'halo' });
  out.push({ k: 'circle', c: s.hd, r: HEAD_R, paint: 'near' });
  // Face-on, one side working: the other side (sage) beside the body, outlined so it reads against it.
  if (s.view === 'front' && !twin) { if (!light.has('leg2')) out.push(...legShapes(s.leg2, 'far', true)); if (!light.has('arm2')) out.push(...armShapes(s.arm2, 'far', true)); }
  // Near side (forest), in front, each with a thin halo so it reads over the body.
  if (twin) { if (!light.has('leg2')) out.push(...legShapes(s.leg2, 'near', true)); if (!light.has('arm2')) out.push(...armShapes(s.arm2, 'near', true)); }
  if (!back.has('leg') && !light.has('leg')) out.push(...legShapes(s.leg, 'near', true));
  if (!back.has('arm') && !light.has('arm')) out.push(...armShapes(s.arm, 'near', true));
  // Joint dots: shoulder, elbow, hip, knee (both sides when both are forest).
  // (Not on a limb drawn behind the body: its dots would land on top of whatever it passes behind.)
  const dots = [...(back.has('arm') || light.has('arm') ? [] : [s.arm.root, s.arm.mid]), ...(back.has('leg') || eitherLeg || light.has('leg') ? [] : [s.leg.root, s.leg.mid]), ...(twin ? [...(light.has('arm2') ? [] : [s.arm2.root, s.arm2.mid]), ...(light.has('leg2') ? [] : [s.leg2.root, s.leg2.mid])] : [])];
  if (!small) for (const c of dots) out.push({ k: 'circle', c, r: JOINT_DOT_R, paint: 'halo' });
  for (const x of gear.filter((x) => !x.behind)) {
    out.push(...withHalo(gearShapes(x.g, x.at, x.deg, x.rope)));
    // The hand closes over the handle (not over an end-on plate, which would hide it).
    if (x.g.at === 'ha' && !(x.g.item === 'dumbbell' && x.g.show === 'end') && x.g.item !== 'medball' && x.g.item !== 'jumprope') out.push({ k: 'circle', c: x.at, r: HAND_R * 0.85, paint: 'near' });
  }
  // A caption sits above the figure (or in a corner) where the figure never reaches; too small to read
  // under SMALL_PX, and left out of cropped thumbnails, which sit beside the move's name anyway.
  if (art.caption && caption) { const c = captionSpot(art); out.push({ k: 'text', x: c.x, y: c.y, text: art.caption, paint: 'iron', end: c.end, mid: c.mid }); }
  return out;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const ptsAttr = (pts: Pt[]) => pts.map((p) => `${r2(p[0])},${r2(p[1])}`).join(' ');

/** SVG markup for a list of shapes (review sheets, tests). Paints are CSS variables. */
export function shapesToSvg(shapes: Shape[]): string {
  return shapes.map((s) => {
    const col = PAINT[s.paint];
    switch (s.k) {
      case 'line': return `<polyline points="${ptsAttr(s.pts)}" fill="none" stroke="${col}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      case 'circle': return `<circle cx="${r2(s.c[0])}" cy="${r2(s.c[1])}" r="${r2(s.r)}" fill="${col}"/>`;
      case 'rect': return `<rect x="${r2(s.x)}" y="${r2(s.y)}" width="${r2(s.w)}" height="${r2(s.h)}" rx="${s.rx}" fill="${col}"${s.t ? ` transform="${s.t}"` : ''}/>`;
      case 'poly': return `<polygon points="${ptsAttr(s.pts)}" fill="${col}" stroke="${col}" stroke-width="${s.w}" stroke-linejoin="round"/>`;
      case 'arc': return `<path d="${s.d}" fill="none" stroke="${col}" stroke-width="${s.w}" stroke-linecap="round"${s.t ? ` transform="${s.t}"` : ''}/>`;
      case 'text': return `<text x="${s.x}" y="${s.y}" text-anchor="${s.mid ? 'middle' : s.end ? 'end' : 'start'}" font-size="6.5" font-family="system-ui, sans-serif" font-weight="600" fill="${col}">${esc(s.text)}</text>`;
    }
  }).join('');
}

/** A whole standalone <svg> for one skeleton. */
export function svgFor(art: ArtData, s: Skeleton, size = 120, extra = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID.w} ${GRID.h}" width="${size}" height="${r2((size * GRID.h) / GRID.w)}"${extra}>${shapesToSvg(shapesFor(art, s))}</svg>`;
}


const boundsCache = new WeakMap<ArtData | Skeleton, [number, number, number, number]>();
/**
 * A square viewBox that holds the whole motion (every keyframe and the frames between), plus the
 * floor under it. Thumbnails use it so small pictures fill their tile; it's fixed per picture, so
 * a thumbnail never changes size or jumps while it moves.
 */
export function motionBox(art: ArtData, poses: Skeleton[], cacheKey: ArtData | Skeleton = art): [number, number, number, number] {
  const hit = boundsCache.get(cacheKey);
  if (hit) return hit;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (p: Pt, r: number) => { x0 = Math.min(x0, p[0] - r); y0 = Math.min(y0, p[1] - r); x1 = Math.max(x1, p[0] + r); y1 = Math.max(y1, p[1] + r); };
  for (const s of poses) {
    for (const l of [s.arm, s.arm2, s.leg, s.leg2]) { grow(l.root, 4); grow(l.mid, 4); grow(l.end, 4); if (l.toe) grow(l.toe, 3); }
    grow(s.hd, HEAD_R); grow(s.sh, 6); grow(s.hip, 6);
    art.gear.forEach((g) => grow(gearAnchor(art, s, g), gearReach(g)));
  }
  y1 = Math.max(y1, FLOOR_Y + STROKE.floor);
  const side = Math.min(GRID.w, Math.max(x1 - x0, y1 - y0) + 6);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const box: [number, number, number, number] = [r2(cx - side / 2), r2(Math.min(cy - side / 2, FLOOR_Y + STROKE.floor + 2 - side)), r2(side), r2(side)];
  boundsCache.set(cacheKey, box);
  return box;
}
