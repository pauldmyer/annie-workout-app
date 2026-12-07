import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z, ZodError } from 'zod';
import { reviewViewsFor, type ArtReviewView } from '../shared/art-review';
import { addDays, localDate } from '../shared/dates';
import { ArtReview, Audience, Exercise, Id, IsoDate, Workout } from '../shared/schema';
import type { Client, Invite as InviteDoc, Publication, PublicPublication } from '../shared/types';
import { hashToken, hmacCode, newCode, newId, newToken, normalizeEmail, sameHash, SESSION_COOKIE } from './auth';
import type { Config } from './config';
import { MemoryRedis } from './db/memory';
import { keys } from './db/keys';
import type { RedisLike } from './db/redis';
import { parseStored, Repo } from './db/repo';
import { MemoryOutbox, type EmailSender } from './email';
import { publishWorkout, republish } from './publish';
import { CodeRecord, UploadTicket, User, VideoRecord } from './records';
import { LocalVideoStore, type VideoStore } from './videos';
import { STORAGE_FULL_MESSAGE, VIDEO_LIMITS } from '../shared/video-limits';
import { Session, Invite } from '../shared/schema';
import { ensureBank, ensurePastCards, ensureTrainers, seedDemo } from './seed';

// Annie's Workout App API (docs/product-spec.md §API). One Hono app, mounted at /api.
// Roles are enforced here and only here: the UI hiding a screen is a convenience, not a control.

export interface Deps {
  redis: RedisLike;
  email: EmailSender;
  now: () => Date;
  config: Config;
  /** Shown by /api/health: which store is behind the API ("memory" or "upstash"). */
  storeName?: string;
  /** Shown by /api/health: the deployed commit (VERCEL_GIT_COMMIT_SHA), if known. */
  version?: string;
  /** Where Annie's form videos go: local files in dev/tests, Vercel Blob in production. */
  videos?: VideoStore;
}

type Env = { Variables: { user: User | null } };
type C = Context<Env>;

const NOT_FOUND = { error: 'Not found' } as const;
const err = (c: C, status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 429 | 500, error: string) => c.json({ error }, status);

/** Trimmed and lower-cased before it is checked, so " Maya@Example.com" works. */
const EmailField = z.string().trim().toLowerCase().pipe(z.email().max(254));
const EmailBody = z.object({ email: EmailField });
const VerifyBody = z.object({ email: EmailField, code: z.string().trim().regex(/^\d{6}$/) });
const PublishBody = z.object({
  audience: Audience,
  date: IsoDate,
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  revision: z.number().int().min(0).optional(),
});
const NewClientBody = z.object({ name: z.string().trim().min(1).max(120), email: EmailField });
const ReinviteBody = z.object({ clientId: Id });
const DevLoginBody = z.object({ userId: Id });
/** Dev seed: an optional day to seed "today" from, so a test that pins the browser's clock and the server agree. */
const DevSeedBody = z.object({ today: IsoDate.optional() });
const ProblemBody = z.object({
  /** What the person saw or expected, in their own words. */
  note: z.string().trim().max(2000),
  /** The screen, e.g. "#/studio/w/w_abc/publish". */
  screen: z.string().max(300),
  workoutId: Id.optional(),
  publicationId: Id.optional(),
  userAgent: z.string().max(400).optional(),
  appVersion: z.string().max(80).optional(),
});

/** Strip what a client must never receive: the draft id and the idempotency key. */
const publicView = ({ workoutId: _w, idempotencyKey: _k, source: _s, repeatOf: _r, ...p }: Publication): PublicPublication => p;

export function createApp(deps: Deps) {
  const { redis, email, now, config } = deps;
  const repo = new Repo(redis);
  const app = new Hono<Env>().basePath('/api');

  // Signed-in data is never stored by a browser or anything in between: every API answer is
  // no-store unless a route says otherwise (offline copies are the app's own, per person: src/offline.ts).
  app.use('*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });

  // One-time setup per process: Annie's bank and the trainer account exist before any request.
  let ready: Promise<void> | null = null;
  const setup = () => (ready ??= (async () => {
    await ensureBank(repo);
    await ensureTrainers(repo, config.trainerEmails, now());
    if (config.seedPastCards) await ensurePastCards(repo);
  })().catch((e) => { ready = null; throw e; }));

  // Health check for Paul, uptime monitors and Claude sessions. No sign-in, no data, no setup:
  // it only proves the function runs and the store answers.
  app.get('/health', async (c) => {
    c.header('Cache-Control', 'no-store');
    const at = now().toISOString();
    try {
      await redis.set(keys.health(), at, { ex: 60 });
      const ok = (await redis.get(keys.health())) !== null;
      return c.json({ ok, store: deps.storeName ?? 'unknown', version: deps.version ?? 'dev', time: at }, ok ? 200 : 503);
    } catch {
      return c.json({ ok: false, store: deps.storeName ?? 'unknown', version: deps.version ?? 'dev', time: at, error: 'Store not reachable' }, 503);
    }
  });

  app.onError((e, c) => {
    if (e instanceof ZodError) return c.json({ error: 'Invalid request', issues: e.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    if (e instanceof SyntaxError) return err(c, 400, 'Invalid JSON');
    console.error('[api]', e);
    return err(c, 500, 'Something went wrong');
  });
  app.notFound((c) => c.json(NOT_FOUND, 404));

  // Every change must be a JSON request. A plain HTML form on another site can't send one
  // without a CORS preflight, which this API never grants. SameSite=Lax covers the rest.
  app.use('*', async (c, next) => {
    // The dev "storage" receives raw video bytes; every other change must be JSON.
    const rawUpload = deps.videos instanceof LocalVideoStore && c.req.method === 'PUT' && c.req.path.startsWith('/api/dev/files/upload/');
    if (!rawUpload && c.req.method !== 'GET' && c.req.method !== 'HEAD' && !(c.req.header('content-type') ?? '').startsWith('application/json')) {
      return err(c, 415, 'Send JSON');
    }
    const length = Number(c.req.header('content-length') ?? 0);
    if (!rawUpload && length > 512 * 1024) return err(c, 413, 'Too large');
    await setup();
    c.header('Cache-Control', 'no-store');
    await next();
  });

  // ── Sessions ──
  const sessionTtl = config.sessionDays * 24 * 3600;
  const writeCookie = (c: C, token: string) =>
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: config.cookieSecure, sameSite: 'Lax', path: '/', maxAge: sessionTtl });

  async function startSession(c: C, user: User) {
    const token = newToken();
    const at = now().toISOString();
    await redis.set(keys.session(hashToken(token)), JSON.stringify(Session.parse({ userId: user.id, createdAt: at, refreshedAt: at })), { ex: sessionTtl });
    writeCookie(c, token);
  }

  app.use('*', async (c, next) => {
    c.set('user', null);
    const token = getCookie(c, SESSION_COOKIE);
    if (token && token.length <= 200) {
      const key = keys.session(hashToken(token));
      const raw = await redis.get(key);
      const session = raw ? parseStored(Session, raw, key) : null;
      const user = session ? await repo.getUser(session.userId) : null;
      if (session && user) {
        c.set('user', user);
        // Rolling session: refresh at most once a day so a weekly client never gets signed out.
        if (now().getTime() - Date.parse(session.refreshedAt) > config.sessionRefreshHours * 3600 * 1000) {
          await redis.set(key, JSON.stringify({ ...session, refreshedAt: now().toISOString() }), { ex: sessionTtl });
          writeCookie(c, token);
        }
      }
    }
    await next();
  });

  const signedIn: MiddlewareHandler<Env> = async (c, next) => (c.get('user') ? next() : err(c, 401, 'Sign in first'));
  const trainerOnly: MiddlewareHandler<Env> = async (c, next) => {
    const u = c.get('user');
    if (!u) return err(c, 401, 'Sign in first');
    if (u.role !== 'trainer') return err(c, 403, 'Not available');
    return next();
  };
  const me = (c: C) => c.get('user')!;

  // ── Auth: email a 6-digit code, verify it, set the cookie ──
  /** Emails a new code. Returns it (for testCodeFor only), or null when the person asked too often. */
  async function sendCode(addr: string, inviteHash?: string): Promise<string | null> {
    const rateKey = keys.codeRate(addr);
    const n = await redis.incr(rateKey);
    if (n === 1) await redis.expire(rateKey, config.codeRequestWindowSeconds);
    if (n > config.codeRequestsPerWindow) return null;
    const code = newCode();
    const rec: CodeRecord = { hash: hmacCode(config.authSecret, addr, code), createdAt: now().toISOString(), inviteHash };
    await redis.set(keys.code(addr), JSON.stringify(rec), { ex: config.codeTtlSeconds });
    await redis.del([keys.codeAttempts(addr)]);
    await email.send({
      to: addr,
      subject: `${code} is your sign-in code for Annie’s workouts`,
      text: `Your code is ${code}\n\nType it into the app to sign in. It works for ${Math.round(config.codeTtlSeconds / 60)} minutes.\nIf you didn’t ask for it, you can ignore this email.`,
    });
    return code;
  }
  /**
   * Trial versions (config.showCodeOnScreen) answer with the code, so the sign-in screen can show it,
   * but only for the reserved fictional domains (example.com/.org/.net): a real person's code never
   * appears on a screen, even on a trial version.
   */
  const testCodeFor = (addr: string, code: string | null) =>
    config.showCodeOnScreen && code && /@example\.(com|org|net)$/.test(addr) ? { testCode: code } : {};

  app.post('/auth/code', async (c) => {
    const addr = normalizeEmail(EmailBody.parse(await c.req.json()).email);
    const user = await repo.getUserByEmail(addr);
    // Who gets a code: people who have joined, and people with a live invite to this address (an
    // iPhone client joins inside the Home Screen app, which never saw the invite link: one code, not
    // two). The emailed code proves the address; verify then claims the invite exactly once, as the
    // link does. Everyone else gets the same answer and no code, so this can't be used to find out
    // who is on Annie's roster.
    let inviteHash: string | undefined;
    if (user && !user.joinedAt && user.inviteHash) {
      const invite = await loadInvite(user.inviteHash);
      if (invite.state === 'ok' && invite.doc.email === addr) inviteHash = user.inviteHash;
    }
    if (user?.joinedAt || inviteHash) {
      const code = await sendCode(addr, inviteHash);
      if (!code) return err(c, 429, 'Too many codes. Wait a few minutes and try again.');
      return c.json({ ok: true, ...testCodeFor(addr, code) });
    }
    return c.json({ ok: true });
  });

  app.post('/auth/verify', async (c) => {
    const body = VerifyBody.parse(await c.req.json());
    const addr = normalizeEmail(body.email);
    const raw = await redis.get(keys.code(addr));
    const rec = raw ? parseStored(CodeRecord, raw, keys.code(addr)) : null;
    const bad = () => err(c, 401, 'That code didn’t work. Check it, or ask for a new one.');
    if (!rec) return bad();
    const attempts = await redis.incr(keys.codeAttempts(addr));
    if (attempts === 1) await redis.expire(keys.codeAttempts(addr), config.codeTtlSeconds);
    if (attempts > config.codeMaxAttempts || !sameHash(rec.hash, hmacCode(config.authSecret, addr, body.code))) {
      if (attempts >= config.codeMaxAttempts) await redis.del([keys.code(addr)]);
      return bad();
    }
    await redis.del([keys.code(addr), keys.codeAttempts(addr)]);
    let user = await repo.getUserByEmail(addr);
    if (!user) return bad();

    if (rec.inviteHash) {
      // Joining through an invite: re-check it now, then claim it exactly once.
      const invite = await loadInvite(rec.inviteHash);
      if (invite.state !== 'ok' || invite.doc.email !== addr || user.inviteHash !== rec.inviteHash) return err(c, 410, 'This invite has expired. Ask Annie to send a new one.');
      if (!(await redis.set(keys.inviteUsed(rec.inviteHash), now().toISOString(), { nx: true, ex: (config.inviteDays + 1) * 24 * 3600 }))) {
        return err(c, 410, 'This invite has already been used.');
      }
      await redis.set(keys.invite(rec.inviteHash), JSON.stringify({ ...invite.doc, usedAt: now().toISOString() }), { ex: (config.inviteDays + 1) * 24 * 3600 });
      user = { ...user, joinedAt: user.joinedAt ?? now().toISOString(), inviteHash: undefined, inviteExpiresAt: undefined };
      await repo.putUser(user);
    } else if (!user.joinedAt) {
      return bad();
    }
    await startSession(c, user);
    return c.json(meView(user));
  });

  app.post('/auth/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await redis.del([keys.session(hashToken(token))]);
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.cookieSecure });
    return c.json({ ok: true });
  });

  const meView = (u: User) => (u.role === 'trainer' ? { role: 'trainer' as const, id: u.id, name: u.name } : { role: 'client' as const, id: u.id, clientId: u.id, name: u.name });
  app.get('/me', signedIn, (c) => c.json(meView(me(c))));

  // ── Invites (anyone with the link) ──
  type InviteState = { state: 'ok'; doc: InviteDoc } | { state: 'missing' } | { state: 'gone' };
  async function loadInvite(hash: string): Promise<InviteState> {
    const raw = await redis.get(keys.invite(hash));
    if (!raw) return { state: 'missing' };
    const doc = parseStored(Invite, raw, keys.invite(hash));
    const used = doc.usedAt || (await redis.get(keys.inviteUsed(hash)));
    if (used || Date.parse(doc.expiresAt) <= now().getTime()) return { state: 'gone' };
    return { state: 'ok', doc };
  }
  const inviteError = (c: C, s: InviteState) =>
    s.state === 'missing' ? c.json(NOT_FOUND, 404) : err(c, 410, 'This invite has expired or was already used. Ask Annie to send a new one.');

  app.get('/invites/:token', async (c) => {
    const s = await loadInvite(hashToken(c.req.param('token')));
    return s.state === 'ok' ? c.json({ name: s.doc.name }) : inviteError(c, s);
  });

  app.post('/invites/:token/accept', async (c) => {
    const hash = hashToken(c.req.param('token'));
    const s = await loadInvite(hash);
    if (s.state !== 'ok') return inviteError(c, s);
    const addr = normalizeEmail(EmailBody.parse(await c.req.json()).email);
    if (addr !== s.doc.email) return err(c, 403, 'This invite is for a different email address.');
    const code = await sendCode(addr, hash);
    if (!code) return err(c, 429, 'Too many codes. Wait a few minutes and try again.');
    return c.json({ ok: true, ...testCodeFor(addr, code) });
  });

  // ── Client: Today and publications ──

  /** Annie's picture reviews for the moves in these publications only (shared/art-review.ts decides what shows). */
  async function artReviewsFor(pubs: Publication[]) {
    const ids = pubs.flatMap((p) => p.snapshot.sections.flatMap((s) => s.moves.map((m) => m.exerciseId)));
    const out: Record<string, ArtReviewView> = ids.length ? reviewViewsFor(await repo.listExercises(), ids) : {};
    // Block-item pictures (Run, Farmer Carry) aren't exercises; their status is shared with everyone.
    if (pubs.length) for (const [id, r] of Object.entries(await repo.listArtReviews())) out[id] = { status: r.status, v: r.v };
    return out;
  }
  app.get('/today', signedIn, async (c) => {
    const u = me(c);
    const today = IsoDate.safeParse(c.req.query('date')).data ?? localDate(now());
    const live = (list: Publication[]) => list.filter((p) => p.status === 'live');
    const byDate = (a: Publication, b: Publication) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt);
    // Open decision #13: today's/upcoming class, the N most recent past classes, and your own.
    const cls = live(await repo.listPublications(keys.classPublications())).sort(byDate);
    const upcoming = cls.filter((p) => p.date >= today);
    const recent = cls.filter((p) => p.date < today).slice(-config.recentClassWorkouts);
    const since = addDays(today, -config.justForYouDaysBack);
    const mine = live(await repo.listPublications(keys.personPublications(u.id), (d) => d >= since)).sort(byDate);
    const shown = [...recent, ...upcoming, ...mine];
    return c.json({ date: today, viewer: meView(u), class: [...recent, ...upcoming].map(publicView), mine: mine.map(publicView), artReviews: await artReviewsFor(shown) });
  });

  /** Clients see live class workouts and their own. "Missing" and "not yours" are the same 404. */
  app.get('/publications/:id', signedIn, async (c) => {
    const u = me(c);
    const id = Id.safeParse(c.req.param('id')).data;
    const p = id ? await repo.getPublication(id) : null;
    if (!p) return c.json(NOT_FOUND, 404);
    if (u.role === 'trainer') return c.json({ ...p, artReviews: await artReviewsFor([p]) });
    const visible = p.status === 'live' && (p.audience.type === 'class' || p.audience.clientId === u.id);
    return visible ? c.json({ ...publicView(p), artReviews: await artReviewsFor([p]) }) : c.json(NOT_FOUND, 404);
  });

  // ── Studio (trainer only). Every route below carries trainerOnly explicitly. ──

  app.get('/workouts', trainerOnly, async (c) => c.json(await repo.listWorkouts()));
  app.get('/workouts/:id', trainerOnly, async (c) => {
    const w = await repo.getWorkout(Id.parse(c.req.param('id')));
    return w ? c.json(w) : c.json(NOT_FOUND, 404);
  });
  /** Draft autosave with compare-and-set: send the revision you started from. */
  app.put('/workouts/:id', trainerOnly, async (c) => {
    const w = Workout.parse(await c.req.json());
    if (w.id !== c.req.param('id')) return err(c, 400, 'Id mismatch');
    const r = await repo.saveWorkout(w, now());
    return r.ok ? c.json(r.workout) : c.json({ error: 'Edited on another device', current: r.current }, 409);
  });
  app.delete('/workouts/:id', trainerOnly, async (c) => {
    await repo.deleteWorkout(Id.parse(c.req.param('id')));
    return c.json({ ok: true });
  });
  app.post('/workouts/:id/publish', trainerOnly, async (c) => {
    const body = PublishBody.parse(await c.req.json());
    const r = await publishWorkout(repo, now(), { ...body, workoutId: Id.parse(c.req.param('id')) });
    if (!r.ok) return err(c, r.status, r.error);
    return c.json(r.publication, r.created ? 201 : 200);
  });

  app.get('/publications', trainerOnly, async (c) => {
    const from = IsoDate.safeParse(c.req.query('from')).data;
    const list = await repo.listPublications(keys.publications(), (d) => !from || d >= from);
    return c.json(list.sort((a, b) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt)));
  });
  /** "Publish again" from Past workouts: the same frozen workout, a new audience and day. */
  app.post('/publications/:id/republish', trainerOnly, async (c) => {
    const body = PublishBody.omit({ revision: true }).parse(await c.req.json());
    const r = await republish(repo, now(), { ...body, publicationId: Id.parse(c.req.param('id')) });
    if (!r.ok) return err(c, r.status, r.error);
    return c.json(r.publication, r.created ? 201 : 200);
  });

  /** Sets status only. The stored snapshot is never rewritten; running sessions keep theirs. */
  app.post('/publications/:id/unpublish', trainerOnly, async (c) => {
    const id = Id.parse(c.req.param('id'));
    if (!(await repo.getPublication(id))) return c.json(NOT_FOUND, 404);
    await repo.setPublicationStatus(id, 'unpublished');
    return c.json({ id, status: 'unpublished' });
  });

  app.get('/exercises', trainerOnly, async (c) => c.json(await repo.listExercises()));
  app.put('/exercises/:id', trainerOnly, async (c) => {
    const e = Exercise.parse(await c.req.json());
    if (e.id !== c.req.param('id')) return err(c, 400, 'Id mismatch');
    await repo.putExercise(e);
    return c.json(e);
  });

  /** Annie's reviews of block-item pictures (exercise pictures keep theirs on the exercise). */
  app.get('/art-reviews', trainerOnly, async (c) => c.json(await repo.listArtReviews()));
  app.put('/art-reviews/:artId', trainerOnly, async (c) => {
    const artId = c.req.param('artId');
    if (!/^block-[a-z0-9-]{1,58}$/.test(artId)) return err(c, 400, 'Only block-item pictures are reviewed here.');
    const r = ArtReview.parse(await c.req.json());
    await repo.putArtReview(artId, r);
    return c.json(r);
  });

  const clientView = (u: User): Client => ({
    id: u.id,
    name: u.name,
    email: u.email,
    status: u.joinedAt ? 'joined' : u.inviteExpiresAt && Date.parse(u.inviteExpiresAt) > now().getTime() ? 'invited' : 'expired',
    inviteExpires: u.joinedAt ? undefined : u.inviteExpiresAt,
    inMainClass: u.inMainClass,
  });
  const roster = async () => (await repo.listUsers()).filter((u) => u.role === 'client').sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name));

  /** Issue a fresh one-use invite for `u`, replacing any earlier link, and email it. */
  async function issueInvite(c: C, u: User): Promise<User> {
    if (u.inviteHash) await redis.del([keys.invite(u.inviteHash)]);
    const token = newToken();
    const hash = hashToken(token);
    const createdAt = now();
    const expiresAt = new Date(createdAt.getTime() + config.inviteDays * 24 * 3600 * 1000);
    const invite: InviteDoc = { userId: u.id, email: u.email, name: u.name, createdAt: createdAt.toISOString(), expiresAt: expiresAt.toISOString() };
    await redis.set(keys.invite(hash), JSON.stringify(Invite.parse(invite)), { ex: (config.inviteDays + 1) * 24 * 3600 });
    const next = { ...u, inviteHash: hash, inviteExpiresAt: invite.expiresAt };
    await repo.putUser(next);
    const base = config.appUrl ?? new URL(c.req.url).origin;
    await email.send({
      to: u.email,
      subject: 'Annie invited you to her workouts',
      text: `Hi ${u.name.split(' ')[0]},\n\nAnnie added you to her workout app. Open this link on your phone to join:\n\n${base}/#/invite/${token}\n\nThe link is just for ${u.email} and works once, for ${config.inviteDays} days.`,
    });
    return next;
  }

  app.get('/clients', trainerOnly, async (c) => c.json((await roster()).map(clientView)));
  /** Add someone to the roster and send their invite (a real send in production: Luke approves first). */
  app.post('/clients', trainerOnly, async (c) => {
    const body = NewClientBody.parse(await c.req.json());
    const addr = normalizeEmail(body.email);
    if (await repo.getUserByEmail(addr)) return err(c, 409, 'That email is already on the roster.');
    const u: User = { id: newId('u'), email: addr, name: body.name, role: 'client', inMainClass: true, createdAt: now().toISOString() };
    await repo.putUser(u);
    return c.json(clientView(await issueInvite(c, u)), 201);
  });
  app.post('/invites', trainerOnly, async (c) => {
    const { clientId } = ReinviteBody.parse(await c.req.json());
    const u = await repo.getUser(clientId);
    if (!u || u.role !== 'client') return c.json(NOT_FOUND, 404);
    if (u.joinedAt) return err(c, 409, 'Already joined.');
    return c.json(clientView(await issueInvite(c, u)), 201);
  });

  // ── Annie's form videos (trainer only). The phone uploads straight to storage. ──
  const VideoStart = z.object({ exerciseId: Id, contentType: z.string().max(100), sizeBytes: z.number().int().min(1), filename: z.string().max(200).optional() });
  const VideoDone = z.object({ durationSec: z.number().min(0).max(36000).optional() });
  const videoRecords = async () => {
    const ids = await redis.smembers(keys.videos());
    const raws = ids.length ? await redis.mget(ids.map(keys.video)) : [];
    return raws.flatMap((r, i) => (r ? [parseStored(VideoRecord, r, keys.video(ids[i]!))] : []));
  };
  /** Every stored file counts, replaced ones too: they're kept until a later cleanup. */
  const usage = async () => ({
    usedBytes: (await videoRecords()).reduce((t, v) => t + v.sizeBytes, 0),
    quotaBytes: config.videoQuotaBytes,
    maxFileBytes: config.videoMaxFileBytes,
    warnAtFraction: VIDEO_LIMITS.warnAtFraction,
    storage: deps.videos?.name ?? null,
  });
  const originOf = (c: C) => config.appUrl ?? new URL(c.req.url).origin;
  const videoErr = (c: C, status: 404 | 413 | 415 | 503, code: string, error: string) => c.json({ error, code }, status);

  app.get('/videos/usage', trainerOnly, async (c) => c.json(await usage()));

  /** Step 1: a one-time ticket for exactly this file. Type, size and quota are checked here. */
  app.post('/videos/uploads', trainerOnly, async (c) => {
    const body = VideoStart.parse(await c.req.json());
    if (!deps.videos) return videoErr(c, 503, 'no-storage', 'Video storage isn’t set up yet.');
    const exercise = await repo.getExercise(body.exerciseId);
    if (!exercise) return c.json(NOT_FOUND, 404);
    const type = body.contentType.split(';')[0]!.trim().toLowerCase();
    if (!(VIDEO_LIMITS.types as readonly string[]).includes(type)) return videoErr(c, 415, 'wrong-type', 'Only MP4 or MOV videos (what an iPhone records) can be uploaded.');
    if (body.sizeBytes > config.videoMaxFileBytes) return videoErr(c, 413, 'too-large', `This video is too big. The limit is ${Math.round(config.videoMaxFileBytes / 1e6)} MB per video.`);
    const u = await usage();
    if (u.usedBytes + body.sizeBytes > u.quotaBytes) return videoErr(c, 413, 'over-quota', STORAGE_FULL_MESSAGE);
    const uploadId = newId('up');
    const ext = type === 'video/quicktime' ? 'mov' : 'mp4';
    const pathname = `videos/${exercise.id}/${newToken().slice(0, 22)}.${ext}`; // public but unguessable
    const ticket = UploadTicket.parse({ exerciseId: exercise.id, pathname, contentType: type, sizeBytes: body.sizeBytes, createdAt: now().toISOString() });
    await redis.set(keys.videoUpload(uploadId), JSON.stringify(ticket), { ex: 2 * 3600 });
    const target = await deps.videos.prepare({ uploadId, pathname, contentType: type, maxBytes: body.sizeBytes, origin: originOf(c) });
    return c.json({ uploadId, target, usage: u }, 201);
  });

  /** Step 2: confirm what arrived, record it, and attach it to the exercise (replacing keeps the old file). */
  app.post('/videos/uploads/:uploadId/complete', trainerOnly, async (c) => {
    const body = VideoDone.parse(await c.req.json());
    if (!deps.videos) return videoErr(c, 503, 'no-storage', 'Video storage isn’t set up yet.');
    const key = keys.videoUpload(Id.parse(c.req.param('uploadId')));
    const raw = await redis.get(key);
    if (!raw) return c.json(NOT_FOUND, 404);
    const ticket = parseStored(UploadTicket, raw, key);
    const stored = await deps.videos.confirm({ pathname: ticket.pathname, origin: originOf(c) });
    if (!stored) return videoErr(c, 404, 'not-uploaded', 'The video didn’t arrive. Try again.');
    if (stored.sizeBytes > config.videoMaxFileBytes) return videoErr(c, 413, 'too-large', 'This video is too big.');
    const exercise = await repo.getExercise(ticket.exerciseId);
    if (!exercise) return c.json(NOT_FOUND, 404);
    const at = now().toISOString();
    const record: VideoRecord = { id: newId('vid'), exerciseId: exercise.id, pathname: ticket.pathname, url: stored.url, contentType: ticket.contentType, sizeBytes: stored.sizeBytes, durationSec: body.durationSec, uploadedAt: at };
    for (const v of await videoRecords()) {
      if (v.exerciseId === exercise.id && !v.replacedAt) await redis.set(keys.video(v.id), JSON.stringify({ ...v, replacedAt: at }));
    }
    await redis.set(keys.video(record.id), JSON.stringify(VideoRecord.parse(record)));
    await redis.sadd(keys.videos(), [record.id]);
    await redis.del([key]);
    const next = { ...exercise, video: { url: stored.url, contentType: ticket.contentType, sizeBytes: stored.sizeBytes, ...(body.durationSec !== undefined ? { durationSec: body.durationSec } : {}), uploadedAt: at } };
    await repo.putExercise(next);
    return c.json({ exercise: next, usage: await usage() });
  });

  /** Remove Annie's video from an exercise. The file stays (snapshots may use it); it's recorded as replaced. */
  app.delete('/exercises/:id/video', trainerOnly, async (c) => {
    const exercise = await repo.getExercise(Id.parse(c.req.param('id')));
    if (!exercise) return c.json(NOT_FOUND, 404);
    const at = now().toISOString();
    for (const v of await videoRecords()) {
      if (v.exerciseId === exercise.id && !v.replacedAt) await redis.set(keys.video(v.id), JSON.stringify({ ...v, replacedAt: at }));
    }
    const { video: _gone, ...next } = exercise;
    await repo.putExercise(next);
    return c.json({ exercise: next, usage: await usage() });
  });

  /**
   * "Report a problem" (Studio only). Records when, where and which workout, and prints it to the
   * server log so it shows up in Vercel's logs next to any error from the same moment.
   */
  app.post('/problems', trainerOnly, async (c) => {
    const body = ProblemBody.parse(await c.req.json());
    const report = { id: newId('prob'), at: now().toISOString(), by: me(c).name, ...body };
    await redis.set(keys.problem(report.id), JSON.stringify(report), { ex: 90 * 24 * 3600 });
    await redis.sadd(keys.problems(), [report.id]);
    console.warn('[problem-report]', JSON.stringify(report));
    return c.json(report, 201);
  });

  /** Full JSON backup. No sessions, codes or invite tokens: nothing that signs anyone in. */
  app.get('/export', trainerOnly, async (c) => {
    c.header('Content-Disposition', `attachment; filename="annie-workouts-${localDate(now())}.json"`);
    return c.json({
      app: 'annie-workout-app',
      format: 1,
      exportedAt: now().toISOString(),
      exercises: await repo.listExercises(),
      artReviews: await repo.listArtReviews(),
      workouts: await repo.listWorkouts(),
      publications: await repo.listPublications(keys.publications()),
      clients: (await roster()).map(clientView),
    });
  });

  // ── Dev tools: only when the server is built for `npm run dev` or Playwright ──
  // The LOCAL video "storage" (dev and tests only; production uses Vercel Blob): receives the
  // phone's upload against its one-time ticket, and serves files with Range.
  if (deps.videos instanceof LocalVideoStore) {
    const store = deps.videos;
    app.put('/dev/files/upload/:uploadId', async (c) => {
      const r = store.receive(c.req.param('uploadId'), c.req.header('content-type') ?? '', new Uint8Array(await c.req.arrayBuffer()));
      return r.ok ? c.json({ ok: true }) : err(c, r.status, r.error);
    });
    app.get('/dev/files/*', (c) => store.serve(c.req.path.replace(/^\/api\/dev\/files\//, ''), c.req.header('range')));
  }

  if (config.devTools) {
    const dev = new Hono<Env>();
    dev.post('/seed', async (c) => {
      if (!(redis instanceof MemoryRedis)) return err(c, 403, 'Seeding only runs on the memory store');
      // A test that pins the browser's day passes it here, so "today" on the server is the same day
      // (noon local time, the same convention as shared/dates.ts). Otherwise the real clock.
      const body = DevSeedBody.parse(await c.req.json().catch(() => ({})));
      redis.flushAll();
      ready = null;
      await setup();
      await seedDemo(repo, config.trainerEmails, body.today ? new Date(`${body.today}T12:00:00`) : now());
      if (email instanceof MemoryOutbox) email.sent.length = 0;
      return c.json({ ok: true });
    });
    dev.get('/users', async (c) => c.json((await repo.listUsers()).filter((u) => u.joinedAt).map((u) => ({ id: u.id, name: u.name, role: u.role })).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'trainer' ? -1 : 1))));
    dev.post('/login', async (c) => {
      const u = await repo.getUser(DevLoginBody.parse(await c.req.json()).userId);
      if (!u?.joinedAt) return c.json(NOT_FOUND, 404);
      await startSession(c, u);
      return c.json(meView(u));
    });
    dev.get('/outbox', (c) => c.json(email instanceof MemoryOutbox ? email.sent : []));
    app.route('/dev', dev);
  }

  return app;
}
