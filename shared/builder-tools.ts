import { compile, total } from './compile';
import { uid } from './templates';
import type { Block, Exercise, MyTemplate, Section, Workout } from './types';

// The builder's second pass (Luke, Dec 10 2026): recent moves in the picker and "Save as template".
// Pure functions, so the screens stay thin and the rules are unit-tested
// (shared/builder-tools.test.ts).

// ── Recent moves ──────────────────────────────────────────────────────────

/** How many recent moves the picker shows. */
export const RECENT_MOVES = 12;

/** The parts of a sent workout Recent reads (a trainer's publication). */
export interface SentForRecent { publishedAt: string; snapshot: { sections: { moves: { exerciseId: string; or?: { exerciseId: string } }[] }[] } }

/**
 * The moves used most recently across the trainer's workouts, drafts and sent, newest first. Worked
 * out from what's there every time (never stored). A workout counts from when it was last edited, a
 * sent one from when it was sent; within one workout, in its order. Only the sets' moves count (every
 * workout has the same warm-up and stretches, so they'd crowd everything else out).
 *   - `exclude`: the workout being built (its moves are already in front of her)
 *   - `keep`: which moves may show (in the bank, not a one-off, not already a favorite)
 */
export function recentMoves(workouts: Pick<Workout, 'id' | 'updatedAt' | 'sections'>[], sent: SentForRecent[], keep: (exerciseId: string) => boolean, opts: { exclude?: string; limit?: number } = {}): string[] {
  const entries = [
    ...workouts.filter((w) => w.id !== opts.exclude).map((w) => ({ at: w.updatedAt, ids: w.sections.flatMap((s) => s.moves.flatMap((m) => (m.or ? [m.exerciseId, m.or] : [m.exerciseId]))) })),
    ...sent.map((p) => ({ at: p.publishedAt, ids: p.snapshot.sections.flatMap((s) => s.moves.flatMap((m) => (m.or ? [m.exerciseId, m.or.exerciseId] : [m.exerciseId]))) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const out: string[] = [];
  const limit = opts.limit ?? RECENT_MOVES;
  for (const e of entries) {
    for (const id of e.ids) {
      if (out.length >= limit) return out;
      if (!out.includes(id) && keep(id)) out.push(id);
    }
  }
  return out;
}

// ── New ids ───────────────────────────────────────────────────────────────

const freshBlock = (b: Block | null | undefined): Block | null =>
  b ? { ...structuredClone(b), id: uid('blk'), items: b.items.map((it) => ({ ...structuredClone(it), id: uid('it') })) } : null;

/** A copy of a set with new ids for it, its moves and its blocks (nothing shared with the original). */
export function copySection(s: Section): Section {
  const c: Section = { ...structuredClone(s), id: uid('sec'), moves: s.moves.map((m) => ({ ...structuredClone(m), id: uid('mv') })), after: freshBlock(s.after) };
  if (s.betweenRounds !== undefined) c.betweenRounds = freshBlock(s.betweenRounds);
  return c;
}

// ── Save as my template ───────────────────────────────────────────────────

/**
 * A workout's structure as a template: its sets and moves, times, warm-up and stretches. Never the day
 * or who it goes to (Preview & send holds those), nor anything about the draft (title, sent, revision).
 */
export function templateFrom(w: Workout, name: string, now = new Date()): MyTemplate {
  const at = now.toISOString();
  const workout: MyTemplate['workout'] = {
    focus: [...w.focus],
    work: w.work,
    rest: w.rest,
    warmup: freshBlock(w.warmup),
    sections: w.sections.map(copySection),
    closing: freshBlock(w.closing),
  };
  if (w.kicker) workout.kicker = w.kicker;
  if (w.template) workout.template = w.template;
  return { id: uid('tpl'), name: name.trim(), workout, createdAt: at, updatedAt: at };
}

/** The words under a draft's title in the builder. */
export const fromTemplateOrigin = (name: string) => `Started from your template “${name}”`;

/**
 * A new draft from her template: a full copy with new ids, titled with the template's name. Changing
 * or deleting the template later never touches it (nor anything already sent from it).
 */
export function draftFrom(t: MyTemplate, now = new Date()): Workout {
  const s = t.workout;
  const w: Workout = {
    id: uid('w'),
    title: t.name,
    focus: [...s.focus],
    work: s.work,
    rest: s.rest,
    warmup: freshBlock(s.warmup),
    sections: s.sections.map(copySection),
    closing: freshBlock(s.closing),
    origin: fromTemplateOrigin(t.name),
    updatedAt: now.toISOString(),
    publishedVersion: 0,
    dirty: true,
    revision: 0,
  };
  if (s.kicker) w.kicker = s.kicker;
  if (s.template) w.template = s.template;
  return w;
}

/**
 * How long a workout from her template runs (compile()), for its tile on Build. A set that isn't full
 * yet counts as filled to its move count, as the built-in tiles do; 0 when there's nothing to time.
 */
export function templateSeconds(t: MyTemplate, byId: Map<string, Exercise>): number {
  const w = draftFrom(t);
  w.sections.forEach((s, i) => { while (s.moves.length < (s.slots ?? 0)) s.moves.push({ id: `slot-${i}-${s.moves.length}`, exerciseId: `slot-${i}-${s.moves.length}` }); });
  return total(compile(w, byId));
}

/** "3 sets · 12 moves" (a Friday-style station circuit: "13 stations · 3 rounds"). */
export function templateOutline(t: MyTemplate): string {
  const secs = t.workout.sections;
  const only = secs[0];
  if (secs.length === 1 && only?.stations) return `${only.moves.length || only.slots || 0} stations · ${only.rounds} rounds`;
  const moves = secs.reduce((n, s) => n + s.moves.length, 0);
  return `${secs.length} ${secs.length === 1 ? 'set' : 'sets'} · ${moves} ${moves === 1 ? 'move' : 'moves'}`;
}
