import { STRETCHES } from '../../shared/template-defaults';
import type { Snapshot } from '../../shared/types';
import type { RunStep } from '../timer/run-steps';

// What the timer shows around the next move (Luke, Dec 8 2026):
//   · the line over its name during a rest: "Up next — grab your weights" only when the move needs them;
//   · its picture: the move's own, a beating heart for Cardio, and both pictures for "Run or Farmer Carry".

type Gear = { equipment?: readonly string[]; equipmentEither?: boolean };
const key = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const STRETCH_KEYS = new Set(STRETCHES.names.map(key));
const isStretch = (name: string) => STRETCH_KEYS.has(key(name)) || /^stretch \d+$/.test(key(name));

/** Block items by name: the between-sets cardio and run, the plank, the stretches. */
const BLOCK_LINES: Record<string, string> = {
  cardio: 'get your heart rate up',
  'run or farmer carry': 'run, or grab heavy dumbbells',
  run: 'get ready to run',
  'farmer carry': 'grab heavy dumbbells',
  plank: 'get on the floor',
};

/** The equipment each move in a snapshot needs (frozen at publish time; older snapshots have none). */
export function gearOf(snapshot: Pick<Snapshot, 'sections'>): (exerciseId?: string) => Gear | undefined {
  const m = new Map(snapshot.sections.flatMap((s) => s.moves.map((x) => [x.exerciseId, x] as const)));
  return (id) => (id ? m.get(id) : undefined);
}

/** "Up next — grab your weights", "Up next — no weights needed", …, or plain "Up next" when it can't tell. */
export function upNextLine(next: RunStep | undefined, gear: (exerciseId?: string) => Gear | undefined): string {
  if (!next) return 'Up next';
  const byName = BLOCK_LINES[key(next.name)] ?? (isStretch(next.name) ? 'time to stretch' : undefined);
  if (byName && (next.block || !next.exerciseId)) return `Up next — ${byName}`;
  const g = gear(next.exerciseId);
  if (!g?.equipment?.length) return byName ? `Up next — ${byName}` : 'Up next';
  const weights = g.equipment.some((e) => e === 'Dumbbells' || e === 'Kettlebell');
  if (weights && g.equipmentEither && g.equipment.includes('Bodyweight')) return 'Up next — weights optional';
  return weights ? 'Up next — grab your weights' : 'Up next — no weights needed';
}

export type Visual = { kind: 'pose'; id: string } | { kind: 'pair'; ids: [string, string] } | { kind: 'heart' };
export const visualKey = (v?: Visual) => (!v ? '' : v.kind === 'pose' ? v.id : v.kind === 'pair' ? v.ids.join('+') : 'heart');

/**
 * The picture for a work step, if any. `ok`: the picture may show (drawn, and allowed for clients);
 * `blockArt`: a block item's picture by name.
 */
export function visualFor(s: RunStep | undefined, ok: (id?: string) => boolean, blockArt: (name?: string) => string | undefined, alt: (id?: string) => string | undefined = () => undefined): Visual | undefined {
  if (!s || s.kind !== 'work' || s.lead || s.showArt === false) return undefined;
  if (s.exerciseId) {
    if (!ok(s.exerciseId)) return undefined;
    // "Bike or Run": both choices side by side, like "Run or Farmer Carry".
    const other = alt(s.exerciseId);
    return other && ok(other) ? { kind: 'pair', ids: [s.exerciseId, other] } : { kind: 'pose', id: s.exerciseId };
  }
  if (key(s.name) === 'cardio') return { kind: 'heart' };
  const own = blockArt(s.name);
  if (own) return ok(own) ? { kind: 'pose', id: own } : undefined;
  // "Run or Farmer Carry": both pictures, side by side (or the one that may show).
  const parts = s.name.split(/\s+or\s+/i);
  if (parts.length === 2) {
    const ids = parts.map((p) => blockArt(p)).filter((id): id is string => !!id && ok(id));
    if (ids.length === 2) return { kind: 'pair', ids: [ids[0]!, ids[1]!] };
    if (ids.length === 1) return { kind: 'pose', id: ids[0]! };
  }
  return undefined;
}
