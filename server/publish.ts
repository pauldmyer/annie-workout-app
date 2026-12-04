import { snapshotOf } from '../shared/compile';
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
  const snapshot = snapshotOf(w, new Map(bank.map((e) => [e.id, e])));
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
