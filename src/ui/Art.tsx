import type { ArtData, ArtPose, Exercise, Group } from '../../shared/types';

// Six ORIGINAL movement-illustration concepts (start → end), drawn for this app.
// One figure system on a 120×120 grid, side view, rounded limbs in currentColor:
// near-side limbs in forest, far-side limbs in sage, dumbbells solid.
// Each picture is DATA, not code: shared/art/<exercise-id>.json (start and end pose).
// Adding a picture for a move = adding that file. Annie reviews each one in Studio → Pictures.

type Pt = [number, number];
type Pose = ArtPose;

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (v: Pt) => Math.hypot(v[0], v[1]);
function headOf(p: Pose): Pt {
  const d = sub(p.sh, p.hip);
  const l = len(d) || 1;
  return [p.sh[0] + (d[0] / l) * 11, p.sh[1] + (d[1] / l) * 11];
}
const nudge = (q: Pt, dx = -3, dy = 0): Pt => [q[0] + dx, q[1] + dy];

// Every picture file, loaded at build time. Keyed by exercise id.
const files = import.meta.glob<ArtData>('../../shared/art/*.json', { eager: true, import: 'default' });
export const ART: ReadonlyMap<string, ArtData> = new Map(Object.values(files).map((a) => [a.exerciseId, a]));
export const hasArt = (exerciseId?: string) => !!exerciseId && ART.has(exerciseId);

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

export function PoseArt({ id, phase, size = 120, title }: { id: string; phase: 'start' | 'end'; size?: number; title?: string }) {
  const art = ART.get(id);
  if (!art) return null;
  const p = art[phase];
  return (
    <svg viewBox="0 0 120 112" width={size} height={(size * 112) / 120} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} className="pose-art">
      <Figure p={p} />
    </svg>
  );
}

/** Two-frame loop: start ↔ end. Respects reduced motion (shows end only). */
export function PoseLoop({ id, size = 120 }: { id: string; size?: number }) {
  return (
    <span className="pose-loop" style={{ width: size, height: (size * 112) / 120 }}>
      <span className="f1"><PoseArt id={id} phase="start" size={size} /></span>
      <span className="f2"><PoseArt id={id} phase="end" size={size} /></span>
    </span>
  );
}

const GLYPH: Partial<Record<Group, string>> = { Legs: 'L', Glutes: 'G', Back: 'B', Biceps: 'Bi', Triceps: 'Tr', Chest: 'C', Shoulders: 'S', Core: 'Co', Cardio: '♥', Stretch: '~' };

/** List thumbnail: the move's picture where one exists, else a calm muscle-group monogram. */
export function MoveThumb({ e, size = 44, animate }: { e?: Pick<Exercise, 'id' | 'groups' | 'name'>; size?: number; animate?: boolean }) {
  // `animate`: the start ↔ end loop (the end pose, still, with reduced motion).
  if (e && hasArt(e.id)) return <span className="thumb art" style={{ width: size, height: size }} data-testid="move-art">{animate ? <PoseLoop id={e.id} size={size + 6} /> : <PoseArt id={e.id} phase="end" size={size + 6} />}</span>;
  const g = e?.groups[0];
  return <span className="thumb" style={{ width: size, height: size }} aria-hidden="true">{g ? GLYPH[g] : '·'}</span>;
}
