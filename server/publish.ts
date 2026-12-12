import { snapshotOf } from '../shared/compile';
import { addDays, localDate } from '../shared/dates';
import type { Audience, Publication } from '../shared/types';
import { newId } from './auth';
import { keys } from './db/keys';
import type { Repo } from './db/repo';

export interface PublishInput {
  workoutId: string;
  audience: Audience;
  date: string;
  note?: string;
  idempotencyKey: string;
  /** The draft revision Annie previewed. If the draft has moved on, publishing is refused. */
  revision?: number;
}

export type PublishResult =
  | { ok: true; created: boolean; publication: Publication }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Publish = compile the stored draft against the stored bank on the server, and freeze it.
 * Idempotent: `SET NX idem:{key}` decides the single winner; a retry with the same key gets
 * the same publication back (double tap, flaky Wi-Fi, a retried request).
 */
export async function publishWorkout(repo: Repo, now: Date, input: PublishInput): Promise<PublishResult> {
  const idemKey = keys.idempotency(input.idempotencyKey);
  const existing = await findExisting(repo, idemKey);
  if (existing) return existing;

  const w = await repo.getWorkout(input.workoutId);
  if (!w) return { ok: false, status: 404, error: 'Not found' };
  if (input.revision !== undefined && input.revision !== w.revision) {
    return { ok: false, status: 409, error: 'This workout changed since you previewed it. Check the preview again.' };
  }
  if (input.audience.type === 'person') {
    const person = await repo.getUser(input.audience.clientId);
    if (!person || person.role !== 'client') return { ok: false, status: 400, error: 'That person is not on the roster.' };
  }
  const bank = await repo.listExercises();
  const byId = new Map(bank.map((e) => [e.id, e]));
  // A move that isn't in the bank (an "Open in app" link named one she doesn't have) is never sent as "?".
  const missing = w.sections.flatMap((s) => s.moves).find((m) => !byId.has(m.exerciseId));
  if (missing) return { ok: false, status: 400, error: `“${missing.missing ?? 'A move'}” isn’t in your exercises. Pick a move for it first.` };
  // An "or" choice must be in the bank too.
  if (w.sections.some((s) => s.moves.some((m) => m.or && !byId.has(m.or)))) return { ok: false, status: 400, error: 'An “or” choice isn’t in your exercises any more. Pick another, or remove it.' };
  const snapshot = snapshotOf(w, byId);
  if (!snapshot.steps.length) return { ok: false, status: 400, error: 'Add at least one move before publishing.' };

  const id = newId('pub');
  if (!(await repo.redis.set(idemKey, id, { nx: true, ex: 30 * 24 * 3600 }))) {
    return (await findExisting(repo, idemKey)) ?? { ok: false, status: 409, error: 'Already publishing. Try again in a moment.' };
  }
  const version = await repo.nextVersion(w.id);
  const publication: Publication = {
    id,
    workoutId: w.id,
    version,
    audience: input.audience,
    date: input.date,
    note: input.note,
    publishedAt: now.toISOString(),
    idempotencyKey: input.idempotencyKey,
    status: 'live',
    snapshot,
    source: w,
  };
  await repo.createPublication(publication);
  await repo.markPublished(w.id, { version, revision: w.revision });
  return { ok: true, created: true, publication };
}

export interface RepublishInput {
  publicationId: string;
  audience: Audience;
  date: string;
  note?: string;
  idempotencyKey: string;
}

/**
 * "Publish again": a new publication of the same frozen workout (snapshot, version and source
 * copied, never recompiled), for a new audience and day. Idempotent like publishing.
 */
export async function republish(repo: Repo, now: Date, input: RepublishInput): Promise<PublishResult> {
  const idemKey = keys.idempotency(input.idempotencyKey);
  const existing = await findExisting(repo, idemKey);
  if (existing) return existing;
  const from = await repo.getPublication(input.publicationId);
  if (!from) return { ok: false, status: 404, error: 'Not found' };
  if (input.audience.type === 'person') {
    const person = await repo.getUser(input.audience.clientId);
    if (!person || person.role !== 'client') return { ok: false, status: 400, error: 'That person is not on the roster.' };
  }
  const id = newId('pub');
  if (!(await repo.redis.set(idemKey, id, { nx: true, ex: 30 * 24 * 3600 }))) {
    return (await findExisting(repo, idemKey)) ?? { ok: false, status: 409, error: 'Already publishing. Try again in a moment.' };
  }
  const publication: Publication = {
    id,
    workoutId: from.workoutId,
    version: from.version,
    audience: input.audience,
    date: input.date,
    note: input.note,
    publishedAt: now.toISOString(),
    idempotencyKey: input.idempotencyKey,
    status: 'live',
    snapshot: from.snapshot,
    source: from.source,
    repeatOf: from.repeatOf ?? from.id,
  };
  await repo.createPublication(publication);
  return { ok: true, created: true, publication };
}

async function findExisting(repo: Repo, idemKey: string): Promise<PublishResult | null> {
  const id = await repo.redis.get(idemKey);
  if (!id) return null;
  // The winner may still be writing; give it a moment before calling it in progress.
  for (let i = 0; i < 10; i++) {
    const p = await repo.getPublication(id);
    if (p) return { ok: true, created: false, publication: p };
    await new Promise((r) => setTimeout(r, 50));
  }
  return { ok: false, status: 409, error: 'Already publishing. Try again in a moment.' };
}

export interface MoveInput {
  publicationId: string;
  date: string;
  idempotencyKey: string;
  /** The trainer's own "today" (their device's day); the server allows one day of slack for time zones. */
  today: string;
}
export type MoveResult = { ok: true; publication: Publication } | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Schedule → Move to another day: the SAME publication (same id, same frozen snapshot) on a new
 * day, not a new publication. Why not "publish again + unpublish"? That makes a second
 * publication with a new id: clients' saved offline copy (kept by id) would be an unpublished
 * leftover, Past workouts would show it twice, and the move couldn't be undone cleanly. Here:
 *  - the stored document is never rewritten (the day lives next to it, like its status)
 *  - a session already running holds the snapshot it loaded, which a move can't change
 *  - clients' Today (and their offline copy, same id) shows the new day on its next load
 *  - no email is ever sent
 *  - idempotent: a retried request (same key) returns the result without moving again, so a
 *    late retry can't undo an Undo; moving to the day it's already on changes nothing.
 */
export async function movePublication(repo: Repo, now: Date, input: MoveInput): Promise<MoveResult> {
  const p = await repo.getPublication(input.publicationId);
  if (!p) return { ok: false, status: 404, error: 'Not found' };
  const idemKey = keys.idempotency(`move:${input.idempotencyKey}`);
  const seen = await repo.redis.get(idemKey);
  if (seen) return seen === p.id ? { ok: true, publication: p } : { ok: false, status: 409, error: 'That request was for another workout.' };
  if (p.status !== 'live') return { ok: false, status: 409, error: 'This workout is unpublished. Publish it again instead.' };
  const earliest = addDays(localDate(now), -1) < input.today ? input.today : addDays(localDate(now), -1);
  if (input.date < earliest) return { ok: false, status: 400, error: 'Pick today or a later day.' };
  if (!(await repo.redis.set(idemKey, p.id, { nx: true, ex: 30 * 24 * 3600 }))) return { ok: true, publication: (await repo.getPublication(p.id))! };
  if (p.date === input.date) return { ok: true, publication: p };
  return { ok: true, publication: await repo.movePublication(p, input.date, now) };
}
