import type { ArtId, Exercise, Group } from '../../shared/types';

// Six ORIGINAL movement-illustration concepts (start → end), drawn for this app.
// One figure system on a 120×120 grid, side view, rounded limbs in currentColor:
// near-side limbs in forest, far-side limbs in sage, dumbbells solid.
// These are concepts for Annie to validate (movement + variant) before scaling to the bank.

type Pt = [number, number];
interface Pose {
  sh: Pt; hip: Pt;
  el: Pt; ha: Pt; kn: Pt; ft: Pt; // near side
  el2?: Pt; ha2?: Pt; kn2?: Pt; ft2?: Pt; // far side (defaults to near, nudged)
  db?: Pt[]; // dumbbell centres
  dbAngle?: number;
  floor?: boolean; // lying / plank: draw the mat
  kb?: Pt;
}

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (v: Pt) => Math.hypot(v[0], v[1]);
function headOf(p: Pose): Pt {
  const d = sub(p.sh, p.hip);
  const l = len(d) || 1;
  return [p.sh[0] + (d[0] / l) * 11, p.sh[1] + (d[1] / l) * 11];
}
const nudge = (q: Pt, dx = -3, dy = 0): Pt => [q[0] + dx, q[1] + dy];

export const POSES: Record<ArtId, { label: string; start: Pose; end: Pose; note: string }> = {
  'goblet-squat': {
    label: 'Goblet Squat', note: 'One dumbbell held at the chest; hips sit straight down, chest tall.',
    start: { sh: [58, 33], hip: [58, 59], el: [65, 45], ha: [66, 36], kn: [60, 83], ft: [58, 107], db: [[67, 35]], dbAngle: 90 },
    end: { sh: [55, 55], hip: [41, 80], el: [64, 64], ha: [65, 55], kn: [65, 79], ft: [62, 107], kn2: [62, 81], ft2: [59, 107], db: [[66, 54]], dbAngle: 90 },
  },
  'bent-over-row': {
    label: 'Bent-Over Row', note: 'Hinge to about 45°, pull both dumbbells to the hips, squeeze.',
    start: { sh: [74, 47], hip: [49, 62], el: [75, 63], ha: [75, 79], kn: [56, 85], ft: [52, 107], db: [[75, 81]] },
    end: { sh: [74, 47], hip: [49, 62], el: [62, 42], ha: [66, 58], kn: [56, 85], ft: [52, 107], db: [[66, 60]] },
  },
  'reverse-lunge': {
    label: 'Reverse Lunge', note: 'Long step back, back knee toward the floor, front knee over the toe.',
    start: { sh: [58, 33], hip: [58, 59], el: [59, 50], ha: [60, 66], kn: [60, 83], ft: [58, 107], db: [[60, 68]], dbAngle: 90 },
    end: { sh: [58, 50], hip: [58, 76], el: [59, 67], ha: [60, 83], kn: [78, 81], ft: [78, 107], kn2: [47, 99], ft2: [30, 104], db: [[60, 85]], dbAngle: 90 },
  },
  'plank-row': {
    label: 'Plank Row', note: 'High plank on the dumbbells; row one side without rocking the hips.',
    start: { sh: [84, 72], hip: [51, 87], el: [84, 88], ha: [84, 103], kn: [34, 95], ft: [16, 103], el2: [81, 88], ha2: [81, 103], db: [[84, 104], [81, 104]], floor: true },
    end: { sh: [84, 72], hip: [51, 87], el: [72, 62], ha: [77, 79], kn: [34, 95], ft: [16, 103], el2: [81, 88], ha2: [81, 103], db: [[77, 81], [81, 104]], floor: true },
  },
  'overhead-press': {
    label: 'Dumbbell Overhead Press', note: 'Ribs down, dumbbells from the shoulders to straight overhead.',
    start: { sh: [58, 35], hip: [58, 61], el: [64, 47], ha: [63, 33], kn: [60, 84], ft: [58, 107], db: [[63, 31]] },
    end: { sh: [58, 35], hip: [58, 61], el: [60, 20], ha: [61, 7], kn: [60, 84], ft: [58, 107], db: [[61, 6]] },
  },
  'glute-bridge': {
    label: 'Glute Bridge (hip taps)', note: 'On the back, weight on the hips; drive the hips up, tap down, repeat.',
    start: { sh: [26, 100], hip: [52, 101], el: [36, 104], ha: [47, 104], kn: [70, 82], ft: [84, 104], db: [[52, 95]], floor: true },
    end: { sh: [26, 100], hip: [54, 80], el: [36, 104], ha: [47, 104], kn: [74, 74], ft: [84, 104], db: [[54, 74]], floor: true },
  },
};

function Figure({ p }: { p: Pose }) {
  const head = headOf(p);
  const el2 = p.el2 ?? nudge(p.el), ha2 = p.ha2 ?? nudge(p.ha), kn2 = p.kn2 ?? nudge(p.kn, -2), ft2 = p.ft2 ?? nudge(p.ft, -4);
  const line = (a: Pt, b: Pt, c: Pt) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}L${c[0]} ${c[1]}`;
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {p.floor ? <path d="M4 108.5h112" stroke="var(--art-floor)" strokeWidth={3} /> : <path d="M20 108.5h80" stroke="var(--art-floor)" strokeWidth={2} />}
      {/* far side */}
      <path d={line(p.hip, kn2, ft2)} stroke="var(--art-far)" strokeWidth={7} />
      <path d={line(p.sh, el2, ha2)} stroke="var(--art-far)" strokeWidth={6} />
      {/* torso + head */}
      <path d={`M${p.sh[0]} ${p.sh[1]}L${p.hip[0]} ${p.hip[1]}`} stroke="var(--art-near)" strokeWidth={11} />
      <circle cx={head[0]} cy={head[1]} r={6.5} fill="var(--art-near)" />
      {/* near side */}
      <path d={line(p.hip, p.kn, p.ft)} stroke="var(--art-near)" strokeWidth={7.5} />
      <path d={line(p.sh, p.el, p.ha)} stroke="var(--art-near)" strokeWidth={6.5} />
      {p.db?.map((d, i) => (
        <g key={i} transform={`translate(${d[0]} ${d[1]}) rotate(${p.dbAngle ?? 0})`} fill="var(--art-iron)" stroke="none">
          <rect x={-6} y={-1.3} width={12} height={2.6} rx={1.3} />
          <rect x={-7.5} y={-3.6} width={4} height={7.2} rx={1.4} />
          <rect x={3.5} y={-3.6} width={4} height={7.2} rx={1.4} />
        </g>
      ))}
    </g>
  );
}

export function PoseArt({ id, phase, size = 120, title }: { id: ArtId; phase: 'start' | 'end'; size?: number; title?: string }) {
  const p = POSES[id][phase];
  return (
    <svg viewBox="0 0 120 112" width={size} height={(size * 112) / 120} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} className="pose-art">
      <Figure p={p} />
    </svg>
  );
}

/** Two-frame loop: start ↔ end. Respects reduced motion (shows end only). */
export function PoseLoop({ id, size = 120 }: { id: ArtId; size?: number }) {
  return (
    <span className="pose-loop" style={{ width: size, height: (size * 112) / 120 }}>
      <span className="f1"><PoseArt id={id} phase="start" size={size} /></span>
      <span className="f2"><PoseArt id={id} phase="end" size={size} /></span>
    </span>
  );
}

const GLYPH: Partial<Record<Group, string>> = { Legs: 'L', Glutes: 'G', Back: 'B', Biceps: 'Bi', Triceps: 'Tr', Chest: 'C', Shoulders: 'S', Core: 'Co', Cardio: '♥', Stretch: '~' };

/** List thumbnail: the actual move where an approved concept exists, else a calm group tile. */
export function MoveThumb({ e, size = 44 }: { e?: Pick<Exercise, 'art' | 'groups' | 'name'>; size?: number }) {
  if (e?.art) return <span className="thumb art" style={{ width: size, height: size }}><PoseArt id={e.art} phase="end" size={size + 6} /></span>;
  const g = e?.groups[0];
  return <span className="thumb" style={{ width: size, height: size }} aria-hidden="true">{g ? GLYPH[g] : '·'}</span>;
}
