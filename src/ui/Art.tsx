import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePrefs } from '../prefs';
import { keyPose, loopSeconds, poseAt } from '../../shared/art-pose';
import { hasArt, useArt } from './art-store';
import { motionBox, shapesFor, type Shape } from '../../shared/art-shapes';
import { GRID, MOTION, PAINT, SMALL_PX } from '../../shared/art-style';
import type { ArtData as Art, Exercise, Group } from '../../shared/types';

// Exercise pictures. Each is a data file (shared/art/<exercise-id>.json) of 1–4 keyframes, drawn by
// one renderer (shared/art-shapes.ts) and moved between keyframes by shared/art-pose.ts.
// The house style is docs/art-style.md. Annie reviews each picture in Studio → Exercises → Pictures.
//
// Performance:
//  - one shared clock (requestAnimationFrame, ~30 fps) drives every moving picture
//  - list thumbnails animate only while on screen, and at most MAX_LIST_ANIMATIONS at once;
//    the rest show their still frame
//  - the timer and the move sheets always animate (`budget={false}`)
//  - reduced motion: the still keyframe, never moving
//  - every picture has a fixed box, so switching between still and moving never shifts the layout,
//    and neither does a picture's data arriving (client screens fetch each picture when shown: ./art-store.ts)

export { hasArt };
// Enough for a whole Friday Circuit on screen, every station an "or" pair (13 × 2). It was 8: on Luke's
// iPhone (Dec 11 2026) stations 8–13 stood still, because station 7's "Bike or Run" took two of the 8.
const MAX_LIST_ANIMATIONS = 32;

function Shapes({ shapes }: { shapes: Shape[] }) {
  return (
    <>
      {shapes.map((s, i) => {
        const col = PAINT[s.paint];
        switch (s.k) {
          case 'line': return <polyline key={i} points={s.pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={col} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" />;
          case 'circle': return <circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.r} fill={col} />;
          case 'rect': return <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} fill={col} transform={s.t} />;
          case 'poly': return <polygon key={i} points={s.pts.map((p) => p.join(',')).join(' ')} fill={col} stroke={col} strokeWidth={s.w} strokeLinejoin="round" />;
          case 'arc': return <path key={i} d={s.d} fill="none" stroke={col} strokeWidth={s.w} strokeLinecap="round" transform={s.t} />;
          case 'text': return <text key={i} x={s.x} y={s.y} textAnchor={s.mid ? 'middle' : s.end ? 'end' : 'start'} fontSize={6.5} fontWeight={600} fill={col}>{s.text}</text>;
        }
      })}
    </>
  );
}

function Frame({ shapes, size, title, box }: { shapes: Shape[]; size: number; title?: string; box?: [number, number, number, number] }) {
  return (
    <svg viewBox={box ? box.join(' ') : `0 0 ${GRID.w} ${GRID.h}`} width={size} height={box ? size : (size * GRID.h) / GRID.w} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} className="pose-art">
      <Shapes shapes={shapes} />
    </svg>
  );
}

/** One keyframe, still. `frame` = a keyframe index, or "still" for the picture's chosen still. */
export function PoseArt({ id, frame = 'still', size = 120, title, crop }: { id: string; frame?: number | 'still'; size?: number; title?: string; crop?: boolean }) {
  const art = useArt(id);
  if (!art) return hasArt(id) ? <svg width={size} height={crop ? size : (size * GRID.h) / GRID.w} className="pose-art" aria-hidden="true" /> : null;
  const i = frame === 'still' ? art.still : Math.min(frame, art.keys.length - 1);
  const pose = keyPose(art, i);
  // A still thumbnail crops to its own pose, so the figure fills the tile.
  return <Frame shapes={shapesFor(art, pose, size < SMALL_PX, !crop && size >= SMALL_PX)} size={size} title={title} box={crop ? motionBox(art, [pose], pose) : undefined} />;
}

/** Moving thumbnails crop to the move's whole extent of motion (sampled once), so they never jump. */
const cropOf = (art: Art) => motionBox(art, Array.from({ length: 24 }, (_, i) => poseAt(art, i / 24)));

// ── Reduced motion ──
const rmQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const subscribeRm = (cb: () => void) => { rmQuery?.addEventListener('change', cb); return () => rmQuery?.removeEventListener('change', cb); };
/** The phone's Reduce Motion, or "Moving pictures" switched off in Settings (this device): still frames. */
export const useReducedMotion = () => {
  const os = useSyncExternalStore(subscribeRm, () => !!rmQuery?.matches, () => false);
  return os || !usePrefs().motion;
};

// ── One shared clock for every moving picture ──
const tickers = new Set<(now: number) => void>();
let raf = 0;
let last = 0;
function loop(now: number) {
  raf = tickers.size ? requestAnimationFrame(loop) : 0;
  if (now - last < 1000 / MOTION.fps - 2) return;
  last = now;
  for (const t of tickers) t(now);
}
function useClock(on: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!on) return;
    tickers.add(setNow);
    if (!raf) raf = requestAnimationFrame(loop);
    return () => { tickers.delete(setNow); };
  }, [on]);
  return now;
}

// ── The list budget: on-screen thumbnails take turns, at most MAX_LIST_ANIMATIONS move at once ──
const active = new Set<symbol>();
const waiting: symbol[] = [];
const grants = new Map<symbol, (on: boolean) => void>();
function request(id: symbol) {
  if (active.has(id) || waiting.includes(id)) return;
  if (active.size < MAX_LIST_ANIMATIONS) { active.add(id); grants.get(id)?.(true); } else waiting.push(id);
}
function release(id: symbol) {
  const w = waiting.indexOf(id);
  if (w >= 0) waiting.splice(w, 1);
  if (!active.delete(id)) return;
  grants.get(id)?.(false);
  const next = waiting.shift();
  if (next) { active.add(next); grants.get(next)?.(true); }
}
let observer: IntersectionObserver | null = null;
const seen = new Map<Element, (visible: boolean) => void>();
function observe(el: Element, cb: (visible: boolean) => void) {
  if (typeof IntersectionObserver === 'undefined') { cb(true); return () => {}; }
  observer ??= new IntersectionObserver((entries) => { for (const e of entries) seen.get(e.target)?.(e.isIntersecting); }, { rootMargin: '40px' });
  seen.set(el, cb);
  observer.observe(el);
  return () => { seen.delete(el); observer?.unobserve(el); };
}
/** True while this element may animate: it's on screen and holds one of the list's slots. */
function useListSlot(ref: React.RefObject<Element | null>, wanted: boolean): boolean {
  const [granted, setGranted] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!wanted || !el) return;
    const id = Symbol('thumb');
    grants.set(id, setGranted);
    const stop = observe(el, (visible) => (visible ? request(id) : release(id)));
    return () => { stop(); release(id); grants.delete(id); setGranted(false); };
  }, [ref, wanted]);
  return granted;
}

/**
 * The moving picture. `budget` (lists): only animates while on screen and within the list budget,
 * otherwise shows the still frame. Without it (timer, move sheets) it always animates.
 */
export function PoseLoop({ id, size = 120, budget = false, crop = false }: { id: string; size?: number; budget?: boolean; crop?: boolean }) {
  const art = useArt(id);
  const reduced = useReducedMotion();
  const box = useRef<HTMLSpanElement>(null);
  const slot = useListSlot(box, budget && !!art && !reduced);
  const moving = !!art && !reduced && (!budget || slot);
  const now = useClock(moving);
  const style = { width: size, height: crop ? size : (size * GRID.h) / GRID.w };
  if (!art) return hasArt(id) ? <span ref={box} className="pose-loop" style={style} /> : null;
  const pose = moving ? poseAt(art, now / 1000 / loopSeconds(art)) : keyPose(art, art.still);
  return (
    <span ref={box} className="pose-loop" data-moving={moving || undefined} style={style}>
      <Frame shapes={shapesFor(art, pose, size < SMALL_PX, !crop && size >= SMALL_PX)} size={size} box={crop ? cropOf(art) : undefined} />
    </span>
  );
}

/** An "or" move ("Bike or Run"): its two pictures with "or" between them (Luke, Dec 11 2026). */
export function OrPair({ a, b, className = '' }: { a: ReactNode; b: ReactNode; className?: string }) {
  return <span className={'or-pair ' + className} data-testid="or-pair">{a}<span className="or-word">or</span>{b}</span>;
}

const GLYPH: Partial<Record<Group, string>> = { Legs: 'L', Glutes: 'G', Back: 'B', Biceps: 'Bi', Triceps: 'Tr', Chest: 'C', Shoulders: 'S', Core: 'Co', Cardio: '♥', Stretch: '~' };

/**
 * List thumbnail: the move's picture where one exists (and `show` allows it), else a calm
 * muscle-group monogram. `animate`: moves while on screen (within the list budget).
 */
/** `missing`: a move Claude's link named that isn't in the bank (a "?" tile until one is picked). */
export function MoveThumb({ e, size = 44, animate, show = true, missing }: { e?: Pick<Exercise, 'id' | 'groups' | 'name'>; size?: number; animate?: boolean; show?: boolean; missing?: boolean }) {
  if (missing) return <span className="thumb missing" style={{ width: size, height: size }} aria-hidden="true" data-testid="missing-thumb">?</span>;
  if (e && show && hasArt(e.id)) {
    return <span className="thumb art" style={{ width: size, height: size }} data-testid="move-art">{animate ? <PoseLoop id={e.id} size={size} budget crop /> : <PoseArt id={e.id} size={size} crop />}</span>;
  }
  const g = e?.groups[0];
  return <span className="thumb" style={{ width: size, height: size }} aria-hidden="true">{g ? GLYPH[g] : '·'}</span>;
}
