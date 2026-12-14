// What `npm run design:brief` prints (scripts/design-brief.ts), kept apart so it can be tested.
// The design-workout skill reads it before suggesting a workout: her templates (the built-in ones and
// her own), her classes, her favorite and recent moves, what's already sent, and every move she has.
// Everything comes from her backup (Studio → Download a backup); nothing is invented.

import { fmt } from '../shared/compile';
import { recentMoves, templateSeconds } from '../shared/builder-tools';
import { TEMPLATES } from '../shared/template-defaults';
import type { LinkWorkout } from '../shared/claude-link';
import type { AppSettings, Block, Exercise, MyTemplate, Publication, Section, Workout } from '../shared/types';

export interface DesignBackup {
  exercises?: Exercise[];
  workouts?: Workout[];
  templates?: MyTemplate[];
  publications?: Publication[];
  settings?: Partial<AppSettings>;
}

const KIND: Record<string, string> = { circuit: 'circuit', straight: 'straight sets', once: 'one pass' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const norm = (s: string) => s.toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();

/** Her bank as the builder offers it: saved moves only (one-off moves live in their one workout). */
export const bankOf = (b: DesignBackup) => (b.exercises ?? []).filter((e) => !e.oneOff);

export function brief(b: DesignBackup, opts: { today: string; recent?: number; sent?: number }): string[] {
  const bank = bankOf(b);
  const byId = new Map((b.exercises ?? []).map((e) => [e.id, e]));
  const name = (id: string) => byId.get(id)?.name ?? `(${id}, not in this backup)`;
  const out: string[] = [];
  const s = b.settings ?? {};

  out.push('CLASSES');
  const classes = s.classes ?? [];
  if (classes.length) for (const c of classes) out.push(`  ${c.name}${c.time ? ` · ${c.time}` : ''}`);
  else out.push('  (no classes set up: "the class" means everyone)');
  if (s.classSchedule?.days?.length) out.push(`  Class days: ${s.classSchedule.days.map((d) => DAYS[d]).join(', ')}`);
  out.push(`  Class workouts: ${s.classWorkouts === 'their-classes' ? 'each client sees only their classes' : 'everyone sees every class'}`);

  out.push('', 'TEMPLATES (built in)');
  for (const [id, t] of Object.entries(TEMPLATES)) out.push(`  ${id}: ${t.title}. ${t.summary}`);
  out.push('', 'HER OWN TEMPLATES (Build → Your templates)');
  if (!b.templates?.length) out.push('  (none yet)');
  for (const t of b.templates ?? []) {
    const secs = templateSeconds(t, byId);
    out.push(`  "${t.name}"${t.workout.template ? ` (from ${t.workout.template})` : ''} · ${fmt(secs)}`);
    for (const sec of t.workout.sections) out.push(`    ${sec.name} · ${KIND[sec.kind]}${sec.kind === 'once' ? '' : ` ${sec.rounds}×`}: ${sec.moves.map((m) => name(m.exerciseId) + (m.or ? ` or ${name(m.or)}` : '')).join(', ') || '(no moves)'}`);
  }

  const favorites = bank.filter((e) => e.favorite);
  out.push('', `FAVORITES (${favorites.length})`, `  ${favorites.map((e) => e.name).join(', ') || '(none starred)'}`);
  const live = (b.publications ?? []).filter((p) => p.status === 'live');
  const recent = recentMoves(b.workouts ?? [], live, (id) => byId.has(id), { limit: opts.recent ?? 12 });
  out.push('', `RECENT MOVES (newest first, as the builder's Recent list)`, `  ${recent.map(name).join(', ') || '(none yet)'}`);

  const className = (ids?: string[]) => (ids?.length ? ids.map((id) => classes.find((c) => c.id === id)?.name ?? id).join(' + ') : 'every class');
  const who = (p: Publication) => (p.audience.type === 'person' ? 'one person' : className(p.audience.classIds));
  const line = (p: Publication) => `  ${p.date} · ${who(p)} · "${p.snapshot.title}" · ${p.snapshot.focus.join(', ') || 'no focus'} · ${fmt(p.snapshot.totalSeconds)}`;
  const upcoming = live.filter((p) => p.date >= opts.today).sort((x, y) => x.date.localeCompare(y.date));
  const past = live.filter((p) => p.date < opts.today).sort((x, y) => y.date.localeCompare(x.date)).slice(0, opts.sent ?? 10);
  out.push('', 'ALREADY SENT, TODAY AND LATER', ...(upcoming.length ? upcoming.map(line) : ['  (nothing)']));
  out.push('', 'SENT RECENTLY (newest first)', ...(past.length ? past.map(line) : ['  (nothing)']));

  out.push('', `HER MOVES (${bank.length}), by category: name [id] · equipment${favorites.length ? ' · ★ favorite' : ''}`);
  const cats = new Map<string, Exercise[]>();
  for (const e of bank) cats.set(e.category ?? 'No category', [...(cats.get(e.category ?? 'No category') ?? []), e]);
  for (const [cat, list] of [...cats].sort(([a], [b2]) => a.localeCompare(b2))) {
    out.push(`  ${cat}`);
    for (const e of list) out.push(`    ${e.name} [${e.id}] · ${e.equipment.join(e.equipmentEither ? ' / ' : ' + ') || 'no equipment'}${e.favorite ? ' · ★' : ''}`);
  }
  return out;
}

const plainBlock = (blk: Block | null | undefined) =>
  blk == null ? blk : { ...Object.fromEntries(Object.entries(blk).filter(([k]) => k !== 'id' && k !== 'items')), items: blk.items.map(({ id: _id, ...it }) => it) };

/** One of her saved sets, in the link format (no ids; "slots" is the builder's, not the link's). */
function linkSet(sec: Section): LinkWorkout['sets'][number] {
  const { id: _id, moves, after, betweenRounds, slots: _slots, ...rest } = sec;
  return {
    ...rest,
    moves: moves.filter((m) => !m.missing).map(({ exerciseId, work, rest: r, showArt, or }) => ({ exerciseId, work, rest: r, showArt, ...(or ? { or: { exerciseId: or } } : {}) })),
    after: plainBlock(after) as LinkWorkout['sets'][number]['after'],
    ...(betweenRounds !== undefined ? { betweenRounds: plainBlock(betweenRounds) as LinkWorkout['sets'][number]['betweenRounds'] } : {}),
  };
}

/** Find her saved template by its exact name (case, spaces and dashes don't matter) or id. Never a near miss. */
export function findTemplate(b: DesignBackup, wanted: string): MyTemplate | undefined {
  return (b.templates ?? []).find((t) => t.id === wanted || norm(t.name) === norm(wanted));
}

/**
 * A starting point for a link from her own template: her sets, timings, warm-up and closing exactly,
 * with her moves in them (change the moves, keep the shape). For `npm run link`.
 */
export function starterFrom(t: MyTemplate): { kind: 'workout'; workout: LinkWorkout } {
  const w = t.workout;
  return {
    kind: 'workout',
    workout: {
      ...(w.template ? { template: w.template } : { template: 'blank' as const }),
      title: t.name,
      ...(w.kicker ? { kicker: w.kicker } : {}),
      focus: w.focus,
      work: w.work,
      rest: w.rest,
      // As the app's own copy (draftFrom): a template without a warm-up starts with none.
      warmup: plainBlock(w.warmup ?? null) as LinkWorkout['warmup'],
      sets: w.sections.map(linkSet),
      closing: plainBlock(w.closing ?? null) as LinkWorkout['closing'],
    },
  };
}
