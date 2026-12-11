import type { z } from 'zod';
import { ArtReview, Exercise, MyTemplate, Workout } from '../../shared/schema';
import type { ArtReview as ArtReviewT, Exercise as ExerciseT, MyTemplate as MyTemplateT, Publication, Workout as WorkoutT } from '../../shared/types';
import { MovedDate, PublicationDoc, PublishedMeta, User } from '../records';
import { keys } from './keys';
import type { RedisLike, SetOptions } from './redis';

// Typed access to every document. Each read is parsed with zod, so a malformed or
// out-of-date document fails loudly here instead of reaching a screen.

const STATUS = new Set(['live', 'unpublished'] as const);
type Status = Publication['status'];

/** A stored document that no longer matches its schema. A server fault (500), never a 400. */
export class StoredDataError extends Error {
  constructor(readonly key: string, cause: unknown) {
    super(`Stored document at ${key} failed validation`, { cause });
  }
}
export function parseStored<S extends z.ZodType>(schema: S, raw: string, key: string): z.infer<S> {
  try {
    return schema.parse(JSON.parse(raw));
  } catch (e) {
    throw new StoredDataError(key, e);
  }
}

export type SaveResult = { ok: true; workout: WorkoutT } | { ok: false; current: WorkoutT | null };

export class Repo {
  constructor(readonly redis: RedisLike) {}

  private async doc<S extends z.ZodType>(schema: S, key: string): Promise<z.infer<S> | null> {
    const raw = await this.redis.get(key);
    return raw === null ? null : parseStored(schema, raw, key);
  }
  private async docs<S extends z.ZodType>(schema: S, ks: string[]): Promise<z.infer<S>[]> {
    if (!ks.length) return [];
    const raws = await this.redis.mget(ks);
    return raws.flatMap((raw, i) => (raw === null ? [] : [parseStored(schema, raw, ks[i]!)]));
  }
  private put(key: string, value: unknown, opts?: SetOptions) {
    return this.redis.set(key, JSON.stringify(value), opts);
  }

  // ── People ──
  getUser(id: string) { return this.doc(User, keys.user(id)); }
  async getUserByEmail(email: string) {
    const id = await this.redis.get(keys.userByEmail(email));
    return id ? this.getUser(id) : null;
  }
  async putUser(u: User) {
    User.parse(u);
    await this.put(keys.user(u.id), u);
    await this.redis.set(keys.userByEmail(u.email), u.id);
    await this.redis.sadd(keys.users(), [u.id]);
  }
  async listUsers() { return this.docs(User, (await this.redis.smembers(keys.users())).map(keys.user)); }

  // ── Annie's bank ──
  async listExercises(): Promise<ExerciseT[]> {
    const list = await this.docs(Exercise, (await this.redis.smembers(keys.exercises())).map(keys.exercise));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }
  async getExercise(id: string) { return this.doc(Exercise, keys.exercise(id)); }
  async putExercise(e: ExerciseT) {
    Exercise.parse(e);
    await this.put(keys.exercise(e.id), e);
    await this.redis.sadd(keys.exercises(), [e.id]);
  }

  /** Reviews of block-item pictures (Run, Farmer Carry), keyed by picture id. Exercise pictures keep theirs on the exercise. */
  async listArtReviews(): Promise<Record<string, ArtReviewT>> {
    const ids = await this.redis.smembers(keys.artReviews());
    const docs = await this.docs(ArtReview, ids.map(keys.artReview));
    return Object.fromEntries(ids.filter((_, i) => docs[i]).map((id, i) => [id, docs[i]!]));
  }
  async putArtReview(artId: string, r: ArtReviewT) {
    ArtReview.parse(r);
    await this.put(keys.artReview(artId), r);
    await this.redis.sadd(keys.artReviews(), [artId]);
  }

  // ── Drafts ──
  /** publishedVersion and dirty are derived from the last publish, never trusted from a client. */
  private async decorate(w: WorkoutT): Promise<WorkoutT> {
    const meta = await this.doc(PublishedMeta, keys.workoutPublished(w.id));
    return { ...w, publishedVersion: meta?.version ?? 0, dirty: !meta || meta.revision !== w.revision };
  }
  async getWorkout(id: string) {
    const w = await this.doc(Workout, keys.workout(id));
    return w ? this.decorate(w) : null;
  }
  async listWorkouts() {
    const list = await this.docs(Workout, (await this.redis.smembers(keys.workouts())).map(keys.workout));
    const out = await Promise.all(list.map((w) => this.decorate(w)));
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  /**
   * Compare-and-set save. `w.revision` must equal the stored revision (0 for a new draft).
   * The SET NX claim on revision+1 means two saves from the same base can't both win,
   * even if they read the draft at the same moment.
   */
  async saveWorkout(w: WorkoutT, now: Date): Promise<SaveResult> {
    const current = await this.getWorkout(w.id);
    const base = current?.revision ?? 0;
    if (w.revision !== base) return { ok: false, current };
    const claimed = await this.redis.set(keys.workoutClaim(w.id, base + 1), '1', { nx: true, ex: 24 * 3600 });
    if (!claimed) return { ok: false, current: await this.getWorkout(w.id) };
    const next = Workout.parse({ ...w, revision: base + 1, updatedAt: now.toISOString() });
    await this.put(keys.workout(w.id), next);
    await this.redis.sadd(keys.workouts(), [w.id]);
    return { ok: true, workout: await this.decorate(next) };
  }
  async deleteWorkout(id: string) {
    await this.redis.del([keys.workout(id), keys.workoutPublished(id)]);
    await this.redis.srem(keys.workouts(), [id]);
  }
  nextVersion(workoutId: string) { return this.redis.incr(keys.workoutVersion(workoutId)); }
  markPublished(workoutId: string, meta: PublishedMeta) { return this.put(keys.workoutPublished(workoutId), meta); }

  // ── The trainer's own templates (Save as my template) ──
  /** Oldest first, so the tiles on Build stay where they were and a new one goes at the end. */
  async listTemplates(): Promise<MyTemplateT[]> {
    const list = await this.docs(MyTemplate, (await this.redis.smembers(keys.templates())).map(keys.template));
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }
  getTemplate(id: string) { return this.doc(MyTemplate, keys.template(id)); }
  async putTemplate(t: MyTemplateT) {
    const parsed = MyTemplate.parse(t);
    await this.put(keys.template(t.id), parsed);
    await this.redis.sadd(keys.templates(), [t.id]);
    return parsed;
  }
  async deleteTemplate(id: string) {
    await this.redis.del([keys.template(id)]);
    await this.redis.srem(keys.templates(), [id]);
  }

  // ── Publications ──
  /**
   * The document (write-once), its status, and the day it was moved to, if it was (Schedule → Move).
   * The snapshot is never touched by a move: only `date` (and `movedFrom`) differ.
   */
  private assemble(id: string, raw: string, status: string | null, moved: string | null): Publication {
    const p: Publication = { ...parseStored(PublicationDoc, raw, keys.publication(id)), status: parseStatus(status) };
    if (!moved) return p;
    const m = parseStored(MovedDate, moved, keys.publicationDate(id));
    return { ...p, date: m.date, movedFrom: m.from };
  }
  async getPublication(id: string): Promise<Publication | null> {
    const [raw, status, moved] = await this.redis.mget([keys.publication(id), keys.publicationStatus(id), keys.publicationDate(id)]);
    if (raw === null) return null;
    return this.assemble(id, raw, status, moved);
  }
  /**
   * Loads only the publications in `index` whose day passes `keepDay`. Index members are `day|id`;
   * a move re-indexes (add the new member, then remove the old one), so for a moment one id can
   * have two members: each id is loaded once and kept by its real day.
   */
  async listPublications(index: string, keepDay: (date: string) => boolean = () => true): Promise<Publication[]> {
    const ids = [...new Set((await this.redis.smembers(index)).map((m) => m.split('|') as [string, string]).filter(([d]) => keepDay(d)).map(([, id]) => id))];
    if (!ids.length) return [];
    const n = ids.length;
    const raws = await this.redis.mget([...ids.map(keys.publication), ...ids.map(keys.publicationStatus), ...ids.map(keys.publicationDate)]);
    return ids.flatMap((id, i) => {
      const raw = raws[i];
      if (raw == null) return [];
      const p = this.assemble(id, raw, raws[n + i] ?? null, raws[2 * n + i] ?? null);
      return keepDay(p.date) ? [p] : [];
    });
  }
  /**
   * Schedule → Move: the same publication (same id, same frozen snapshot) on another day. The
   * day is stored next to the document, like its status, so the document stays write-once.
   */
  async movePublication(p: Publication, date: string, now: Date) {
    const from = p.movedFrom ?? p.date;
    const moved: MovedDate = { date, from, movedAt: now.toISOString() };
    await this.redis.set(keys.publicationDate(p.id), JSON.stringify(MovedDate.parse(moved)));
    const indexes = [keys.publications(), p.audience.type === 'class' ? keys.classPublications() : keys.personPublications(p.audience.clientId)];
    for (const ix of indexes) await this.redis.sadd(ix, [`${date}|${p.id}`]);
    for (const ix of indexes) await this.redis.srem(ix, [`${p.date}|${p.id}`]);
    return { ...p, date, movedFrom: from };
  }
  /** Someone started this workout (once per person). Returns how many people have. */
  async recordRun(pubId: string, userId: string): Promise<void> {
    if (await this.redis.sadd(keys.publicationRuns(pubId), [userId])) await this.redis.incr(keys.publicationRunCount(pubId));
  }
  async runCounts(ids: string[]): Promise<number[]> {
    if (!ids.length) return [];
    return (await this.redis.mget(ids.map(keys.publicationRunCount))).map((v) => Number(v ?? 0));
  }
  /** Write-once: SET NX. The snapshot is never rewritten after this. */
  async createPublication(p: Publication) {
    const { status, ...doc } = p;
    // Status first: anyone who can see the document can also see its status.
    await this.redis.set(keys.publicationStatus(p.id), status);
    const written = await this.put(keys.publication(p.id), PublicationDoc.parse(doc), { nx: true });
    if (!written) throw new Error(`Publication ${p.id} already exists`);
    const member = `${p.date}|${p.id}`;
    await this.redis.sadd(keys.publications(), [member]);
    if (p.audience.type === 'class') await this.redis.sadd(keys.classPublications(), [member]);
    else await this.redis.sadd(keys.personPublications(p.audience.clientId), [member]);
  }
  setPublicationStatus(id: string, status: Status) { return this.redis.set(keys.publicationStatus(id), status); }

  /**
   * Start fresh before the reveal (Luke, Dec 11 2026): every sent or scheduled workout except Annie's
   * past cards (`keep`), with who started it, every draft and every saved template. People, exercises,
   * pictures, videos, settings and classes are untouched. Returns how many of each went.
   */
  async startFresh(keep: (p: Publication) => boolean) {
    const gone = (await this.listPublications(keys.publications())).filter((p) => !keep(p));
    const ids = new Set(gone.map((p) => p.id));
    if (gone.length) await this.redis.del(gone.flatMap((p) => [keys.publication(p.id), keys.publicationStatus(p.id), keys.publicationDate(p.id), keys.publicationRuns(p.id), keys.publicationRunCount(p.id)]));
    const indexes = new Set([keys.publications(), keys.classPublications(), ...gone.flatMap((p) => (p.audience.type === 'person' ? [keys.personPublications(p.audience.clientId)] : []))]);
    for (const ix of indexes) {
      const members = (await this.redis.smembers(ix)).filter((m) => ids.has(m.split('|')[1] ?? ''));
      if (members.length) await this.redis.srem(ix, members);
    }
    const drafts = await this.redis.smembers(keys.workouts());
    for (const id of drafts) await this.deleteWorkout(id);
    const templates = await this.redis.smembers(keys.templates());
    for (const id of templates) await this.deleteTemplate(id);
    return { workouts: gone.length, drafts: drafts.length, templates: templates.length };
  }
}

function parseStatus(s: string | null): Status {
  if (s && STATUS.has(s as Status)) return s as Status;
  throw new Error(`Bad publication status: ${s}`);
}
