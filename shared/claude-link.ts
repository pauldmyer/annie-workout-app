import { z } from 'zod';
import { Block, BlockItem, Exercise as ExerciseSchema, Id, IsoDate, Section, Seconds, SectionKind, TemplateId, Workout as WorkoutSchema } from './schema';
import { TEMPLATES } from './template-defaults';
import { blankFrom, classTransition, newSection, uid, type Routines } from './templates';
import type { Audience, Block as BlockT, ClassGroup, Client, Exercise, Section as SectionT, Workout } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// "Open in app" links (docs/family-project-plan.md §7). Claude puts a workout or a new exercise into
// a link (or a code to paste); opening it as a trainer fills in a NEW draft in the builder, or the
// new-move form. Nothing is saved, sent or overwritten until a person taps Send or Save.
//
//   code:  aw<version>.<base64url of deflate-raw JSON>.<checksum>
//   link:  <app>/#/studio/from-claude/<code>   (after "#", so the code never reaches the server)
//
// The checksum only catches a code that was cut off or garbled in copying. It isn't a lock: the
// safety comes from what a link can do (fill in a draft for a signed-in trainer, checked against the
// same schemas as everything else) and from a person confirming.
//
// Versions: every format ever shipped keeps its reader in PARSERS, so a link from an older Claude
// still opens. A link from a newer app says "update the app" instead of guessing.
// ─────────────────────────────────────────────────────────────────────────────

export const LINK_VERSION = 1;
/** The route a link opens: `#/studio/from-claude/<code>`. */
export const LINK_ROUTE = '/studio/from-claude/';
/** A move the link named that isn't in the bank (with `missing` holding the name it gave). */
export const MISSING_MOVE = '_missing';
/** Longer than any real workout (a full 4x2 is about 1–2 KB), short enough to refuse junk early. */
export const MAX_CODE_LENGTH = 20_000;
const MAX_JSON_BYTES = 200_000;

// ── The format (version 1), built from the app's own schemas ───────────────────

/** A timed item of a block, as in the app (no id: the app gives it one). */
const LinkBlockItem = BlockItem.omit({ id: true }).strict();
/** A block (warm-up, between sets, between rounds, closing), as in the app, without ids. */
const LinkBlock = Block.omit({ id: true, items: true }).extend({ items: z.array(LinkBlockItem).max(100) }).strict();

/** One move: Annie's exercise id (from her backup), or her exact name for it. Either is enough. */
const LinkMove = z.object({
  exerciseId: Id.optional(),
  name: z.string().trim().min(1).max(120).optional(),
  work: Seconds.optional(),
  rest: Seconds.optional(),
  showArt: z.boolean().optional(),
  /** An "or" choice ("Bike or Run"): a second move from her bank, by id or exact name. */
  or: z.object({ exerciseId: Id.optional(), name: z.string().trim().min(1).max(120).optional() }).strict()
    .refine((m) => !!(m.exerciseId || m.name), 'An "or" choice needs its exerciseId or its name').optional(),
}).strict().refine((m) => !!(m.exerciseId || m.name), 'Each move needs its exerciseId or its name');

/** One set. Left out: what the template's set of the same number has (or a fresh set). */
const LinkSet = z.object({
  name: Section.shape.name.optional(),
  label: Section.shape.label,
  kind: SectionKind.optional(),
  rounds: Section.shape.rounds.optional(),
  work: Seconds.optional(),
  rest: Seconds.optional(),
  stations: z.boolean().optional(),
  roundTiming: Section.shape.roundTiming,
  moves: z.array(LinkMove).max(50),
  /** What runs after this set. null = just the rest. Left out = the template's (Between sets on a 4x2). */
  after: LinkBlock.nullable().optional(),
  betweenRounds: LinkBlock.nullable().optional(),
}).strict();

export const LinkWorkout = z.object({
  /** Starts from this template, with Annie's own warm-up and stretches (Settings). Default: Custom. */
  template: TemplateId.optional(),
  title: z.string().trim().min(1).max(200),
  kicker: WorkoutSchema.shape.kicker,
  focus: WorkoutSchema.shape.focus.optional(),
  work: Seconds.optional(),
  rest: Seconds.optional(),
  /** null = no warm-up. Left out = the template's (Annie's warm-up). */
  warmup: LinkBlock.nullable().optional(),
  sets: z.array(LinkSet).min(1).max(30),
  /** null = no closing. Left out = the template's (plank and stretches on a 4x2). */
  closing: LinkBlock.nullable().optional(),
}).strict();

/** Who and when, chosen on Preview & send (she can change both; nothing is sent until she taps Send). */
export const LinkSend = z.object({
  date: IsoDate.optional(),
  /** Class names as Annie wrote them ("6 am class"), or their ids. Left out: every class. */
  classes: z.array(z.string().trim().min(1).max(60)).min(1).max(12).optional(),
  /** One person instead: their name as on the roster, their email, or their id. */
  person: z.string().trim().min(1).max(254).optional(),
}).strict().refine((s) => !(s.classes && s.person), 'Send to classes or to one person, not both');

/** A new exercise, in Annie's words: the fields of the app's exercise, without anything the app sets. */
export const LinkExercise = ExerciseSchema.pick({
  aliases: true, groups: true, focus: true, equipment: true, equipmentEither: true, category: true,
  primaryMuscle: true, secondaryMuscles: true, cue: true, easier: true, harder: true, demoUrl: true,
  sides: true, switchNote: true, spoken: true,
}).partial().extend({ name: z.string().trim().min(1).max(120) }).strict();

export const LinkPayload = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('workout'), workout: LinkWorkout, send: LinkSend.optional() }).strict(),
  z.object({ kind: z.literal('exercise'), exercise: LinkExercise }).strict(),
]);
export type LinkPayload = z.infer<typeof LinkPayload>;
export type LinkWorkout = z.infer<typeof LinkWorkout>;
export type LinkSend = z.infer<typeof LinkSend>;
export type LinkExercise = z.infer<typeof LinkExercise>;

/**
 * Readers for every version ever shipped, each returning the CURRENT payload. When the format
 * changes: add version 2's schema, keep reading version 1 here (upgrading it), never remove one.
 */
const PARSERS: Record<number, (json: unknown) => z.ZodSafeParseResult<LinkPayload>> = {
  1: (json) => LinkPayload.safeParse(json),
};

// ── Encoding ─────────────────────────────────────────────────────────────────

/** FNV-1a, 32 bits, base 36: enough to notice a code cut short or mistyped. */
function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
const toB64url = (bytes: Uint8Array) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
async function deflate(text: string): Promise<Uint8Array> {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
/** Inflate, refusing anything that grows past MAX_JSON_BYTES (a tiny code can't unpack into megabytes). */
async function inflate(bytes: Uint8Array): Promise<string> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_JSON_BYTES) { await reader.cancel(); throw new Error('too big'); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return new TextDecoder('utf-8', { fatal: true }).decode(all);
}

/** The code for a payload (checked first: a link that wouldn't open is never made). */
export async function encodeLink(payload: LinkPayload): Promise<string> {
  const clean = LinkPayload.parse(payload);
  const body = toB64url(await deflate(JSON.stringify(clean)));
  return `aw${LINK_VERSION}.${body}.${checksum(body)}`;
}
export const linkUrl = (base: string, code: string) => `${base.replace(/\/+$/, '')}/#${LINK_ROUTE}${code}`;

// ── Decoding ─────────────────────────────────────────────────────────────────

export type LinkProblem = 'empty' | 'bad' | 'incomplete' | 'newer' | 'invalid';
export type Decoded =
  | { ok: true; version: number; payload: LinkPayload; /** Stable per link: opening it again finds the same draft. */ key: string }
  | { ok: false; reason: LinkProblem; message: string; details?: string[] };

const MESSAGES: Record<LinkProblem, string> = {
  empty: 'Paste the code from Claude first.',
  bad: 'This isn’t a code from Claude, or part of it is missing. Copy the whole link or code from Claude again.',
  incomplete: 'This code is incomplete or was changed. Copy the whole link or code from Claude again.',
  newer: 'This link is from a newer version of the app. Close the app and open it again to update, then try the link again.',
  invalid: 'Claude’s link has something the app can’t use. Ask Claude to make it again.',
};
const fail = (reason: LinkProblem, details?: string[]): Decoded => ({ ok: false, reason, message: MESSAGES[reason], ...(details?.length ? { details } : {}) });

/** The code from whatever was pasted: the code itself, or a whole link (spaces and line breaks from a chat are dropped). */
export function extractCode(text: string): string {
  const s = text.replace(/\s+/g, '');
  const at = s.indexOf('from-claude/');
  // A link at the end of a sentence, or in <…> or quotes, picks up a character that isn't part of it.
  const code = (at >= 0 ? s.slice(at + 'from-claude/'.length) : s).replace(/^[#<"'“‘(]+/, '').split(/[?&#/]/)[0] ?? '';
  return code.replace(/[.,;:!?)\]>"'”’]+$/, '');
}

export async function decodeLink(input: string): Promise<Decoded> {
  const code = extractCode(input);
  if (!code) return fail('empty');
  if (code.length > MAX_CODE_LENGTH) return fail('bad');
  const parts = code.split('.');
  const v = /^aw(\d{1,3})$/.exec(parts[0] ?? '');
  if (!v) return fail('bad');
  const version = Number(v[1]);
  const parse = PARSERS[version];
  if (!parse) return version > LINK_VERSION ? fail('newer') : fail('bad');
  if (parts.length !== 3 || !parts[1] || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return fail('incomplete');
  if (checksum(parts[1]) !== parts[2]) return fail('incomplete');
  let json: unknown;
  try {
    json = JSON.parse(await inflate(fromB64url(parts[1])));
  } catch {
    return fail('bad');
  }
  const r = parse(json);
  if (!r.success) return fail('invalid', r.error.issues.slice(0, 6).map((i) => `${i.path.join('.') || 'link'}: ${i.message}`));
  return { ok: true, version, payload: r.data, key: parts[2]! };
}

// ── Turning a workout link into a draft ──────────────────────────────────────

/** Names compared the way people type them: case, spaces, dashes and apostrophes don't matter. */
export const sameName = (a: string, b: string) => norm(a) === norm(b);
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—−]/g, '-').replace(/[‘’]/g, "'").replace(/\s*-\s*/g, ' - ').replace(/\s+/g, ' ').trim();

/**
 * The bank move a link means: its id, else Annie's exact name, else an alias only one move has.
 * Never a near match: anything else is "not found" and Annie picks.
 */
export function findMove(bank: readonly Exercise[], m: { exerciseId?: string; name?: string }): Exercise | undefined {
  const live = bank.filter((e) => !e.oneOff);
  const byId = m.exerciseId ? live.find((e) => e.id === m.exerciseId) : undefined;
  if (byId || !m.name) return byId;
  const named = live.filter((e) => sameName(e.name, m.name!));
  if (named.length === 1) return named[0];
  if (named.length > 1) return undefined;
  const aka = live.filter((e) => e.aliases.some((a) => sameName(a, m.name!)));
  return aka.length === 1 ? aka[0] : undefined;
}

export interface NotFound { set: number; setName: string; position: number; name: string }
export interface BuiltDraft {
  workout: Workout;
  /** Moves that aren't in the bank: "not found, pick a move" in the builder. */
  notFound: NotFound[];
  /** Anything else worth saying (a block item that isn't one of her moves). */
  notes: string[];
}

export const ORIGIN = 'From Claude: check this workout before you send it.';
export const isFromClaude = (w: Pick<Workout, 'origin'>) => w.origin.startsWith('From Claude');

/**
 * A new draft from a link: the template first (Annie's warm-up, between-sets block and stretches),
 * then the link's title, timing and sets. Checked with the app's Workout schema before it's used.
 */
export function buildDraft(lw: LinkWorkout, bank: readonly Exercise[], opts: { routines?: Routines; blankDefaults?: { work: number; rest: number } } = {}): BuiltDraft {
  const template = lw.template ?? 'blank';
  const base = blankFrom(template, opts.routines);
  const notFound: NotFound[] = [];
  const notes: string[] = [];
  const block = (lb: z.infer<typeof LinkBlock>, where: string): BlockT => ({
    ...lb,
    id: uid('blk'),
    items: lb.items.map((it) => {
      const item = { ...it, id: uid('it') };
      if (item.exerciseId && !bank.some((e) => e.id === item.exerciseId && !e.oneOff)) {
        delete item.exerciseId;
        notes.push(`${where}: “${item.name}” isn’t one of your exercises, so it runs by its name only.`);
      }
      return item;
    }),
  });
  const pick = <T,>(given: T | undefined, fallback: T): T => (given === undefined ? fallback : given);

  const w: Workout = {
    ...base,
    title: lw.title,
    kicker: pick(lw.kicker, base.kicker),
    focus: lw.focus ?? [],
    work: lw.work ?? (template === 'blank' && opts.blankDefaults ? opts.blankDefaults.work : base.work),
    rest: lw.rest ?? (template === 'blank' && opts.blankDefaults ? opts.blankDefaults.rest : base.rest),
    warmup: lw.warmup === undefined ? base.warmup : lw.warmup && block(lw.warmup, 'Warm-up'),
    closing: lw.closing === undefined ? base.closing : lw.closing && block(lw.closing, 'Closing'),
    origin: ORIGIN,
    updatedAt: new Date().toISOString(),
  };
  const between = TEMPLATES[template].betweenSets;
  w.sections = lw.sets.map((ls, i): SectionT => {
    const s: SectionT = structuredClone(base.sections[i] ?? newSection(i));
    const name = ls.name ?? s.name;
    s.name = name;
    if (ls.label !== undefined) s.label = ls.label;
    if (ls.kind) s.kind = ls.kind;
    if (ls.rounds) s.rounds = ls.rounds;
    if (ls.work !== undefined) s.work = ls.work;
    if (ls.rest !== undefined) s.rest = ls.rest;
    if (ls.stations !== undefined) s.stations = ls.stations;
    if (ls.roundTiming) s.roundTiming = ls.roundTiming;
    else if (s.roundTiming?.length) {
      // The template's per-round timing follows the number of rounds (as in the builder).
      while (s.roundTiming.length < s.rounds) s.roundTiming.push({ ...s.roundTiming.at(-1)!, label: undefined });
      s.roundTiming.length = s.rounds;
    }
    const last = i === lw.sets.length - 1;
    s.after = last ? null : ls.after !== undefined ? ls.after && block(ls.after, `After ${name}`) : base.sections[i]?.after ?? (between ? classTransition() : null);
    if (ls.betweenRounds !== undefined) s.betweenRounds = ls.betweenRounds && block(ls.betweenRounds, `Between rounds of ${name}`);
    s.moves = ls.moves.map((m, mi) => {
      const e = findMove(bank, m);
      // An "or" choice that isn't one of her moves is left out (said in the notes), never guessed.
      const or = m.or ? findMove(bank, m.or) : undefined;
      if (m.or && !or) notes.push(`“${m.or.name ?? m.or.exerciseId}” (an “or” choice in ${name}) isn’t one of her moves, so it was left out.`);
      const ref = { id: uid('mv'), exerciseId: e?.id ?? MISSING_MOVE, ...(or && or.id !== e?.id ? { or: or.id } : {}), ...(m.work !== undefined ? { work: m.work } : {}), ...(m.rest !== undefined ? { rest: m.rest } : {}), ...(m.showArt !== undefined ? { showArt: m.showArt } : {}) };
      if (e) return ref;
      const asked = m.name ?? m.exerciseId!;
      notFound.push({ set: i, setName: name, position: mi + 1, name: asked });
      return { ...ref, missing: asked.slice(0, 120) };
    });
    return s;
  });
  return { workout: WorkoutSchema.parse(w), notFound, notes };
}

/** Moves in a draft that aren't in the bank (from a link, or one that has gone): it can't be sent yet. */
export function missingMoves(w: Workout, byId: Map<string, Exercise>): { si: number; mi: number; name: string }[] {
  return w.sections.flatMap((s, si) => s.moves.flatMap((m, mi) => (byId.has(m.exerciseId) ? [] : [{ si, mi, name: m.missing ?? 'A move' }])));
}

// ── Who and when ─────────────────────────────────────────────────────────────

export interface SendPlan {
  /** A day from today on, or none (she picks). */
  date?: string;
  /** Left out: the usual (every class). */
  audience?: Audience;
  /** Anything that didn't match ("No class called “8 am”"): shown in the builder. */
  notes: string[];
}

/** The link's "send" against Annie's classes and roster now. Nothing near-matched: unknown names are said, not guessed. */
export function resolveSend(send: LinkSend | undefined, ctx: { today: string; classes?: readonly ClassGroup[]; clients: readonly Client[] }): SendPlan {
  const notes: string[] = [];
  if (!send) return { notes };
  let date: string | undefined;
  if (send.date && send.date < ctx.today) notes.push(`The day Claude picked (${send.date}) has passed: pick a day.`);
  else date = send.date;
  let audience: Audience | undefined;
  if (send.person) {
    const who = send.person;
    const live = ctx.clients.filter((c) => c.status !== 'expired');
    const byId = live.find((c) => c.id === who);
    const byEmail = live.filter((c) => c.email.toLowerCase() === who.toLowerCase());
    const byName = live.filter((c) => sameName(c.name, who));
    const match = byId ?? (byEmail.length === 1 ? byEmail[0] : byName.length === 1 ? byName[0] : undefined);
    if (match) audience = { type: 'person', clientId: match.id };
    else notes.push(byName.length > 1 ? `More than one person is called “${who}”: pick them on Preview & send.` : `No one called “${who}” on your roster: pick who gets it on Preview & send.`);
  } else if (send.classes) {
    const list = ctx.classes ?? [];
    if (list.length) {
      const ids: string[] = [];
      for (const name of send.classes) {
        const k = list.find((c) => c.id === name) ?? list.find((c) => sameName(c.name, name));
        if (k) { if (!ids.includes(k.id)) ids.push(k.id); } else notes.push(`No class called “${name}”: pick the class on Preview & send.`);
      }
      if (ids.length) audience = { type: 'class', classIds: ids };
    } else audience = { type: 'class' };
  }
  return { ...(date ? { date } : {}), ...(audience ? { audience } : {}), notes };
}

// ── A new exercise ───────────────────────────────────────────────────────────

/** What the new-move form starts with, and a move she already has by that name (shown, not merged). */
export function exerciseDraft(le: LinkExercise, bank: readonly Exercise[]): { prefill: LinkExercise; same?: Exercise } {
  const same = bank.find((e) => !e.oneOff && (sameName(e.name, le.name) || e.aliases.some((a) => sameName(a, le.name))));
  return { prefill: le, ...(same ? { same } : {}) };
}
