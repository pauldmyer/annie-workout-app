import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z, ZodError } from 'zod';
import { reviewViewsFor, type ArtReviewView } from '../shared/art-review';
import { addDays, localDate } from '../shared/dates';
import { AppSettingsPatch, ArtReview, Audience, Exercise, Id, IsoDate, MyTemplate, Workout } from '../shared/schema';
import type { AppSettings as AppSettingsT, Client, Invite as InviteDoc, Publication, PublicPublication } from '../shared/types';
import { classesFor, seesClassWorkout } from '../shared/classes';
import { hashToken, hmacCode, newCode, newId, newToken, normalizeEmail, sameHash, SESSION_COOKIE } from './auth';
import type { Config } from './config';
import { MemoryRedis } from './db/memory';
import { keys } from './db/keys';
import type { RedisLike } from './db/redis';
import { parseStored, Repo } from './db/repo';
import { MemoryOutbox, type EmailSender } from './email';
import { movePublication, publishWorkout, republish } from './publish';
import { weekStart } from '../shared/calendar';
import { CodeRecord, EmailChange, UploadTicket, User, VideoRecord } from './records';
import { clientSettings, readSettings, writeSettings } from './settings';
import { LocalVideoStore, type VideoStore } from './videos';
import { BACKUP_NAME, backupName, MemoryBackupStore, overflow, type BackupStore } from './backups';
import { STORAGE_FULL_MESSAGE, VIDEO_LIMITS } from '../shared/video-limits';
import { Session, Invite } from '../shared/schema';
import { ensureBank, ensurePastCards, ensureTrainers, seedDemo } from './seed';
import { createHmac } from 'node:crypto';
import { HOME_SCREEN_GUIDE_URL } from '../shared/links';
import { LIVE, LiveAction, LivePlace, LiveSession, type LiveFeed } from '../shared/live';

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
  /** Real email is set up (Resend, production): Settings shows it, and "Send a test email" works. */
  emailLive?: boolean;
  /** Where the automatic nightly backups go: memory in dev/tests, a private Vercel Blob store in production. */
  backups?: BackupStore;
}

type Env = { Variables: { user: User | null } };
type C = Context<Env>;

const NOT_FOUND = { error: 'Not found' } as const;
const err = (c: C, status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 429 | 500, error: string) => c.json({ error }, status);

/** Trimmed and lower-cased before it is checked, so " Maya@Example.com" works. */
const EmailField = z.string().trim().toLowerCase().pipe(z.email().max(254));
const EmailBody = z.object({ email: EmailField });
/** What the last automatic backup was (keys.backupLast). */
const BackupLast = z.object({ name: z.string(), sizeBytes: z.number(), at: z.string() });
const VerifyBody = z.object({ email: EmailField, code: z.string().trim().regex(/^\d{6}$/) });
const PublishBody = z.object({
  audience: Audience,
  date: IsoDate,
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  revision: z.number().int().min(0).optional(),
});
const NewClientBody = z.object({ name: z.string().trim().min(1).max(120), email: EmailField });
const EditClientBody = z.object({ name: z.string().trim().min(1).max(120).optional(), email: EmailField.optional() });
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
  /** What the timer's sound did lately on that device (src/timer/voice.ts → soundReport). */
  sound: z.string().max(1600).optional(),
});

/** Strip what a client must never receive: the draft id and the idempotency key. */
const publicView = ({ workoutId: _w, idempotencyKey: _k, source: _s, repeatOf: _r, ...p }: Publication): PublicPublication => p;
/**
 * A class workout for some classes carries their names, for the client's label ("6 am class"), and
 * any class workout its classes' earliest time, so the same day's list in class order (Dec 10 2026).
 */
const named = (p: PublicPublication, classes: AppSettingsT['classes']): PublicPublication => {
  if (p.audience.type !== 'class' || !classes) return p;
  const to = classesFor(classes, p.audience);
  const time = to.map((k) => k.time).filter((t): t is string => !!t).sort()[0];
  return { ...p, ...(p.audience.classIds && to.length ? { classNames: to.map((c) => c.name) } : {}), ...(time ? { classTime: time } : {}) };
};
/**
 * A client sees a live workout that's theirs, or a class workout: any class's when "Class workouts" is
 * Everyone (the default), else only for a class they're in. "Missing" and "not yours" are the same 404
 * (a workout sent to one person is invisible to everyone else, whatever the setting).
 */
const clientSees = (p: Publication, userId: string, s: Pick<AppSettingsT, 'classes' | 'classWorkouts'>) =>
  p.status === 'live' && (p.audience.type === 'class' ? seesClassWorkout(s.classes, userId, p.audience, s.classWorkouts === 'everyone') : p.audience.clientId === userId);

export function createApp(deps: Deps) {
  const { redis, email, config } = deps;
  // Development only: a test that pins the browser's day (POST /api/dev/seed { today }) moves the
  // server's clock to the same day, so "today" and "yesterday" agree on both sides. Without it a test
  // pinned to Dec 9 broke once the real date passed Dec 10 (Schedule's Undo was refused as "the past").
  let devShiftMs = 0;
  const now = () => new Date(deps.now().getTime() + devShiftMs);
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
      // The day of the last automatic backup (null: none yet), so a check-up can see a missed night
      // without signing in. Only the date: nothing about what's in it.
      const lastBackup = deps.backups ? ((await redis.get(keys.backupDay())) ?? null) : undefined;
      return c.json({ ok, store: deps.storeName ?? 'unknown', version: deps.version ?? 'dev', time: at, ...(lastBackup !== undefined ? { lastBackup } : {}) }, ok ? 200 : 503);
    } catch {
      return c.json({ ok: false, store: deps.storeName ?? 'unknown', version: deps.version ?? 'dev', time: at, error: 'Store not reachable' }, 503);
    }
  });

  // ── Automatic nightly backups (Luke, Dec 15 2026). Vercel calls this once a night (scripts/vercel/output.mjs →
  // crons). No sign-in: it can only make TODAY's backup if there isn't one yet, and it answers with nothing
  // but whether it did, so calling it again (or anyone calling it) costs one database read. The file is the
  // same one "Download a backup" gives, saved to private storage; the newest 30 are kept.
  app.get('/cron/backup', async (c) => {
    c.header('Cache-Control', 'no-store');
    const store = deps.backups;
    if (!store) return c.json({ ok: false, made: false, reason: 'No backup storage is connected.' }, 503);
    const day = localDate(now());
    if ((await redis.get(keys.backupDay())) === day) return c.json({ ok: true, made: false, day });
    if (!(await redis.set(keys.backupLock(), '1', { nx: true, ex: 300 }))) return c.json({ ok: true, made: false, day, reason: 'Already being made.' });
    try {
      // Checked again with the lock held: another call may have finished it in between.
      if ((await redis.get(keys.backupDay())) === day) return c.json({ ok: true, made: false, day });
      await setup();
      const name = backupName(day);
      const body = JSON.stringify(await backupBody());
      await store.put(name, body);
      const files = await store.list();
      const old = overflow(files);
      await store.remove(old);
      await redis.set(keys.backupLast(), JSON.stringify({ name, sizeBytes: Buffer.byteLength(body), at: now().toISOString() }));
      await redis.set(keys.backupDay(), day);
      return c.json({ ok: true, made: true, day, kept: files.length - old.length });
    } catch (e) {
      console.error('[backup] the nightly backup failed', e);
      return c.json({ ok: false, made: false, day, reason: 'The backup could not be saved.' }, 500);
    } finally {
      await redis.del([keys.backupLock()]);
    }
  });

  // ── Live class, part 1 (no sign-in, no setup): the clock phones line up with, and the feed of the
  // TV's button presses. The feed's id is an HMAC of the publication id, handed only to people who
  // can read the workout (part 2 below); it holds only presses and times. Served from Vercel's cache
  // for up to LIVE.cacheSeconds, so many phones cost at most one database read per second per class.
  app.get('/live/clock', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ now: now().getTime() });
  });
  app.get('/live/feed/:feed', async (c) => {
    const feed = c.req.param('feed');
    if (!/^[A-Za-z0-9_-]{32}$/.test(feed)) return c.json(NOT_FOUND, 404);
    const raw = await redis.get(keys.live(feed));
    const s = raw ? LiveSession.safeParse(JSON.parse(raw)).data : undefined;
    const body: LiveFeed = { session: s ? { id: s.id, presses: s.presses } : null };
    c.header('Cache-Control', `public, max-age=0, s-maxage=${LIVE.cacheSeconds}`);
    return c.json(body);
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
    await redis.set(keys.session(hashToken(token)), JSON.stringify(Session.parse({ userId: user.id, createdAt: at, refreshedAt: at, epoch: user.sessionEpoch ?? 0 })), { ex: sessionTtl });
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
      // A session from before "Sign out of all devices" (or before trainer access was removed) is over.
      if (session && user && (session.epoch ?? 0) !== (user.sessionEpoch ?? 0)) await redis.del([key]);
      else if (session && user) {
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
  const emailToClients = async () => (await readSettings(redis, config)).emailToClients;

  // ── Sign-in limits (Dec 14 2026, security sweep) ──
  /**
   * One network address may make so many sign-in requests per 15 minutes. Vercel sets x-real-ip /
   * x-forwarded-for itself (a caller can't choose them there); without either (npm run dev, tests) there's
   * no limit. The address is hashed before it's stored.
   */
  const ipLimited: MiddlewareHandler<Env> = async (c, next) => {
    const ip = c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (ip) {
      const key = keys.ipRate(hashToken(`${config.authSecret}|${ip}`));
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, 15 * 60);
      if (n > config.authRequestsPerIp) return err(c, 429, 'Too many tries from here. Wait 15 minutes and try again.');
    }
    return next();
  };
  /** Wrong codes for this address today: past the cap, no code is accepted (or sent) until tomorrow. */
  const failsKey = (addr: string) => keys.codeFailsDay(addr);
  const tooManyFails = async (addr: string) => Number((await redis.get(failsKey(addr))) ?? 0) >= config.codeFailsPerDay;
  async function countFail(addr: string) {
    const n = await redis.incr(failsKey(addr));
    if (n === 1) await redis.expire(failsKey(addr), 24 * 3600);
  }
  const lockedOut = (c: C) => err(c, 429, 'Too many wrong codes today. Try again tomorrow, or ask Annie.');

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

  app.post('/auth/code', ipLimited, async (c) => {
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
      // "Send email to clients" off (before launch): only trainers get codes. Same answer, no code.
      if (user!.role !== 'trainer' && !(await emailToClients())) { held('a sign-in code', user!.role); return c.json({ ok: true }); }
      if (await tooManyFails(addr)) return lockedOut(c);
      const code = await sendCode(addr, inviteHash);
      if (!code) return err(c, 429, 'Too many codes. Wait a few minutes and try again.');
      return c.json({ ok: true, ...testCodeFor(addr, code) });
    }
    return c.json({ ok: true });
  });

  app.post('/auth/verify', ipLimited, async (c) => {
    const body = VerifyBody.parse(await c.req.json());
    const addr = normalizeEmail(body.email);
    const raw = await redis.get(keys.code(addr));
    const rec = raw ? parseStored(CodeRecord, raw, keys.code(addr)) : null;
    const bad = () => err(c, 401, 'That code didn’t work. Check it, or ask for a new one.');
    if (!rec) return bad();
    if (await tooManyFails(addr)) { await redis.del([keys.code(addr)]); return lockedOut(c); }
    const attempts = await redis.incr(keys.codeAttempts(addr));
    if (attempts === 1) await redis.expire(keys.codeAttempts(addr), config.codeTtlSeconds);
    if (attempts > config.codeMaxAttempts || !sameHash(rec.hash, hmacCode(config.authSecret, addr, body.code))) {
      await countFail(addr);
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
    return c.json(await meFull(user));
  });

  app.post('/auth/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await redis.del([keys.session(hashToken(token))]);
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.cookieSecure });
    return c.json({ ok: true });
  });

  const meView = (u: User) => (u.role === 'trainer' ? { role: 'trainer' as const, id: u.id, name: u.name } : { role: 'client' as const, id: u.id, clientId: u.id, name: u.name });
  app.get('/me', signedIn, async (c) => c.json(await meFull(me(c))));

  // ── Settings: the person's own account (everyone signed in) ──

  const isOwner = (u: User) => config.trainerEmails.includes(u.email);
  /** Everything the app needs about the person signed in, plus the settings every app reads. */
  async function meFull(u: User) {
    return { ...meView(u), email: u.email, owner: isOwner(u), ...(u.role === 'trainer' ? { welcomed: !!u.welcomedAt } : {}), app: clientSettings(await readSettings(redis, config)) };
  }
  /** Email to clients off (the pre-launch switch, Settings → Admin): note what was held back in the log. */
  const held = (what: string, role: string) => console.warn(`[email-switch] off: ${what} for a ${role} not emailed`);

  /** The Studio's welcome was seen (finished or skipped): it isn't shown again for this account. Sends nothing. */
  app.post('/me/welcomed', signedIn, async (c) => {
    const u = me(c);
    if (u.role !== 'trainer') return err(c, 403, 'Only for trainers.');
    const next = u.welcomedAt ? u : { ...u, welcomedAt: now().toISOString() };
    if (next !== u) await repo.putUser(next);
    return c.json(await meFull(next));
  });

  const NameBody = z.object({ name: z.string().trim().min(1).max(120) });
  app.put('/me', signedIn, async (c) => {
    const { name } = NameBody.parse(await c.req.json());
    const next = { ...me(c), name };
    await repo.putUser(next);
    return c.json(await meFull(next));
  });

  /**
   * Change my email: a code goes to the NEW address; the old one keeps working until the code is
   * typed in. Owners' addresses are set in Vercel (TRAINER_EMAILS), not here. An address someone
   * else already uses gets the same answer and no code (no finding out who's on the roster).
   */
  app.post('/me/email', signedIn, async (c) => {
    const u = me(c);
    const addr = normalizeEmail(EmailBody.parse(await c.req.json()).email);
    if (isOwner(u)) return err(c, 403, 'Your address is an owner address. Paul changes it in Vercel (TRAINER_EMAILS).');
    if (addr === u.email) return err(c, 400, 'That’s already your email.');
    if (u.role !== 'trainer' && !(await readSettings(redis, config)).emailToClients) {
      held('an email-change code', u.role);
      return err(c, 409, 'Email changes are paused until Annie’s app opens to everyone. Try again later.');
    }
    if (await repo.getUserByEmail(addr)) return c.json({ ok: true });
    const rateKey = keys.codeRate(addr);
    const n = await redis.incr(rateKey);
    if (n === 1) await redis.expire(rateKey, config.codeRequestWindowSeconds);
    if (n > config.codeRequestsPerWindow) return err(c, 429, 'Too many codes. Wait a few minutes and try again.');
    const code = newCode();
    const rec: EmailChange = { email: addr, hash: hmacCode(config.authSecret, addr, code), createdAt: now().toISOString() };
    await redis.set(keys.emailChange(u.id), JSON.stringify(rec), { ex: config.codeTtlSeconds });
    await redis.del([keys.emailChangeAttempts(u.id)]);
    await email.send({
      to: addr,
      subject: `${code} confirms your new email for Annie’s workouts`,
      text: `Your code is ${code}\n\nType it into the app to use this address from now on. It works for ${Math.round(config.codeTtlSeconds / 60)} minutes.\nIf you didn’t ask for it, you can ignore this email.`,
    });
    return c.json({ ok: true, ...testCodeFor(addr, code) });
  });

  const CodeBody = z.object({ code: z.string().trim().regex(/^\d{6}$/) });
  app.post('/me/email/verify', signedIn, async (c) => {
    const u = me(c);
    const { code } = CodeBody.parse(await c.req.json());
    const key = keys.emailChange(u.id);
    const raw = await redis.get(key);
    const rec = raw ? parseStored(EmailChange, raw, key) : null;
    const bad = () => err(c, 401, 'That code didn’t work. Check it, or ask for a new one.');
    if (!rec) return bad();
    if (await tooManyFails(rec.email)) { await redis.del([key]); return lockedOut(c); }
    const attempts = await redis.incr(keys.emailChangeAttempts(u.id));
    if (attempts === 1) await redis.expire(keys.emailChangeAttempts(u.id), config.codeTtlSeconds);
    if (attempts > config.codeMaxAttempts || !sameHash(rec.hash, hmacCode(config.authSecret, rec.email, code))) {
      await countFail(rec.email);
      if (attempts >= config.codeMaxAttempts) await redis.del([key]);
      return bad();
    }
    await redis.del([key, keys.emailChangeAttempts(u.id)]);
    if (await repo.getUserByEmail(rec.email)) return err(c, 409, 'That address can’t be used. Ask Annie.');
    const next = { ...u, email: rec.email };
    await repo.putUser(next);
    await redis.del([keys.userByEmail(u.email)]);
    console.info(`[account] ${u.id} changed their email`);
    return c.json(await meFull(next));
  });

  /** Sign out of every device: all of this person's sessions end, this one too. */
  app.post('/auth/logout-everywhere', signedIn, async (c) => {
    const u = me(c);
    await repo.putUser({ ...u, sessionEpoch: (u.sessionEpoch ?? 0) + 1 });
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await redis.del([keys.session(hashToken(token))]);
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.cookieSecure });
    return c.json({ ok: true });
  });

  /** How many people can open the Studio. */
  const trainers = async () => (await repo.listUsers()).filter((u) => u.role === 'trainer');

  /** Delete my account and my own data. Owners can't (they're in TRAINER_EMAILS), nor the last trainer. */
  app.post('/me/delete', signedIn, async (c) => {
    z.object({ confirm: z.literal(true) }).parse(await c.req.json());
    const u = me(c);
    if (isOwner(u)) return err(c, 403, 'Owners can’t delete their account here. Paul removes an owner in Vercel (TRAINER_EMAILS).');
    if (u.role === 'trainer' && (await trainers()).length <= 1) return err(c, 409, 'You’re the last trainer. Add another trainer first.');
    await deleteUser(u);
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: config.cookieSecure });
    console.info(`[account] ${u.id} (${u.role}) deleted their account`);
    return c.json({ ok: true });
  });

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

  app.post('/invites/:token/accept', ipLimited, async (c) => {
    const hash = hashToken(c.req.param('token'));
    const s = await loadInvite(hash);
    if (s.state !== 'ok') return inviteError(c, s);
    const addr = normalizeEmail(EmailBody.parse(await c.req.json()).email);
    if (addr !== s.doc.email) return err(c, 403, 'This invite is for a different email address.');
    if (!(await emailToClients())) { held('an invite code', 'client'); return err(c, 409, 'Annie’s app isn’t sending emails yet, so no code was sent. Ask Annie when it opens.'); }
    if (await tooManyFails(addr)) return lockedOut(c);
    const code = await sendCode(addr, hash);
    if (!code) return err(c, 429, 'Too many codes. Wait a few minutes and try again.');
    return c.json({ ok: true, ...testCodeFor(addr, code) });
  });

  // ── Client: Today and publications ──

  /** Annie's picture reviews for the moves in these publications only (shared/art-review.ts decides what shows). */
  async function artReviewsFor(pubs: Publication[]) {
    const ids = pubs.flatMap((p) => p.snapshot.sections.flatMap((s) => s.moves.flatMap((m) => (m.or ? [m.exerciseId, m.or.exerciseId] : [m.exerciseId]))));
    const out: Record<string, ArtReviewView> = ids.length ? reviewViewsFor(await repo.listExercises(), ids) : {};
    // Block-item pictures (Run, Farmer Carry) aren't exercises; their status is shared with everyone.
    if (pubs.length) for (const [id, r] of Object.entries(await repo.listArtReviews())) out[id] = { status: r.status, v: r.v };
    return out;
  }
  app.get('/today', signedIn, async (c) => {
    const u = me(c);
    // The phone's own day (time zones differ by a day at most). A client can't pass another day to see
    // class workouts Annie hasn't opened yet (Dec 14 2026, security sweep); a trainer sees them all anyway.
    const serverDay = localDate(now());
    const asked = IsoDate.safeParse(c.req.query('date')).data;
    const today = asked && (u.role === 'trainer' || (asked >= addDays(serverDay, -1) && asked <= addDays(serverDay, 1))) ? asked : serverDay;
    const live = (list: Publication[]) => list.filter((p) => p.status === 'live');
    const byDate = (a: Publication, b: Publication) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt);
    // Open decision #13: today's/upcoming class, the N most recent past classes, and your own.
    // Only the classes they're in (Settings → Admin → Classes; a trainer sees every class's).
    const settings = await readSettings(redis, config);
    const cls = live(await repo.listPublications(keys.classPublications()))
      .filter((p) => u.role === 'trainer' || seesClassWorkout(settings.classes, u.id, p.audience, settings.classWorkouts === 'everyone')).sort(byDate);
    // Class workouts ahead: today's and the next class day's (Today shows "Next class"), and, if
    // Settings → Admin → "Clients can see upcoming workouts" is "This week", the rest of this week.
    const seeWeek = u.role === 'client' && settings.clientsSeeUpcoming === 'this-week';
    const weekEnd = addDays(weekStart(today), 6);
    const nextDay = cls.find((p) => p.date > today)?.date;
    const upcoming = cls.filter((p) => p.date === today || p.date === nextDay || (seeWeek && p.date > today && p.date <= weekEnd));
    const recent = cls.filter((p) => p.date < today).slice(-config.recentClassWorkouts);
    const since = addDays(today, -config.justForYouDaysBack);
    const mine = live(await repo.listPublications(keys.personPublications(u.id), (d) => d >= since)).sort(byDate);
    const shown = [...recent, ...upcoming, ...mine];
    // "This week" (only when that setting is on): the caller's own class and personal workouts after today.
    const thisWeek = seeWeek ? [...upcoming, ...mine].filter((p) => p.date > today && p.date <= weekEnd).sort(byDate).map((p) => p.id) : undefined;
    const view = (p: Publication) => named(publicView(p), settings.classes);
    return c.json({ date: today, viewer: meView(u), class: [...recent, ...upcoming].map(view), mine: mine.map(view), artReviews: await artReviewsFor(shown), ...(thisWeek ? { thisWeek } : {}) });
  });

  /** Clients see live class workouts and their own. "Missing" and "not yours" are the same 404. */
  app.get('/publications/:id', signedIn, async (c) => {
    const u = me(c);
    const id = Id.safeParse(c.req.param('id')).data;
    const p = id ? await repo.getPublication(id) : null;
    if (!p) return c.json(NOT_FOUND, 404);
    if (u.role === 'trainer') return c.json({ ...p, artReviews: await artReviewsFor([p]) });
    const settings = await readSettings(redis, config);
    return clientSees(p, u.id, settings) ? c.json({ ...named(publicView(p), settings.classes), artReviews: await artReviewsFor([p]) }) : c.json(NOT_FOUND, 404);
  });

  /**
   * The timer was started (Start tapped, online): remembered once per person, so Schedule can say
   * whether anyone has run a workout before it's unpublished. Same visibility rule (and 404) as reading it.
   */
  app.post('/publications/:id/started', signedIn, async (c) => {
    const u = me(c);
    const id = Id.safeParse(c.req.param('id')).data;
    const p = id ? await repo.getPublication(id) : null;
    const visible = !!p && (u.role === 'trainer' || clientSees(p, u.id, await readSettings(redis, config)));
    if (!visible) return c.json(NOT_FOUND, 404);
    await repo.recordRun(p!.id, u.id);
    return c.json({ ok: true });
  });

  // ── Live class, part 2: joining, and the TV's presses (shared/live.ts; docs/timing-rules.md → Live class) ──
  const feedIdFor = (pubId: string) => createHmac('sha256', config.authSecret).update(`live|${pubId}`).digest('base64url').slice(0, 32);
  /** A phone joining: the feed's id, for anyone who can read the workout (same rule and 404 as reading it). */
  app.get('/live/:id', signedIn, async (c) => {
    const u = me(c);
    const id = Id.safeParse(c.req.param('id')).data;
    const p = id ? await repo.getPublication(id) : null;
    const visible = !!p && p.status === 'live' && (u.role === 'trainer' || clientSees(p, u.id, await readSettings(redis, config)));
    if (!visible) return c.json(NOT_FOUND, 404);
    return c.json({ feed: feedIdFor(p!.id) });
  });
  /** The class TV's button presses. "start" opens a fresh session; the rest add to it (a Resume carries the TV's place). */
  app.post('/live/:id', trainerOnly, async (c) => {
    const u = me(c);
    const id = Id.safeParse(c.req.param('id')).data;
    const p = id ? await repo.getPublication(id) : null;
    if (!p) return c.json(NOT_FOUND, 404);
    const body = z.object({ action: LiveAction, at: z.number().int().nonnegative().optional(), place: LivePlace.optional() }).parse(await c.req.json());
    const serverNow = now().getTime();
    const feed = feedIdFor(p.id);
    const key = keys.live(feed);
    let t = body.at !== undefined && Math.abs(body.at - serverNow) <= LIVE.maxSkewMs ? body.at : serverNow;
    let session: LiveSession;
    if (body.action === 'start') {
      session = { id: newId('live'), pubId: p.id, by: u.id, presses: [{ a: 'start', t }] };
    } else {
      const raw = await redis.get(key);
      const prev = raw ? LiveSession.safeParse(JSON.parse(raw)).data : undefined;
      const press = { a: body.action, ...(body.action === 'resume' && body.place ? { place: body.place } : {}) };
      if (prev) {
        t = Math.max(t, prev.presses.at(-1)?.t ?? 0); // presses stay in order
        session = LiveSession.parse({ ...prev, presses: [...prev.presses, { ...press, t }] });
      } else if (press.place) {
        // Picked up a paused class whose Start never got here (no Wi-Fi then): phones can join from now.
        session = { id: newId('live'), pubId: p.id, by: u.id, presses: [{ ...press, t }] };
      } else return err(c, 409, 'No live class to update. Start the timer again.');
    }
    await redis.set(key, JSON.stringify(session), { ex: LIVE.ttlSeconds });
    return c.json({ feed, id: session.id, t });
  });

  // ── Studio (trainer only). Every route below carries trainerOnly explicitly. ──

  /** A class workout must be for classes that exist (Settings → Admin → Classes). */
  async function unknownClass(audience: Publication['audience']): Promise<string | null> {
    if (audience.type !== 'class' || !audience.classIds) return null;
    const { classes } = await readSettings(redis, config);
    return audience.classIds.every((id) => classes?.some((k) => k.id === id)) ? null : 'That class doesn’t exist any more. Pick the classes again.';
  }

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
    const bad = await unknownClass(body.audience);
    if (bad) return err(c, 400, bad);
    const r = await publishWorkout(repo, now(), { ...body, workoutId: Id.parse(c.req.param('id')) });
    if (!r.ok) return err(c, r.status, r.error);
    return c.json(r.publication, r.created ? 201 : 200);
  });

  app.get('/publications', trainerOnly, async (c) => {
    const from = IsoDate.safeParse(c.req.query('from')).data;
    const list = (await repo.listPublications(keys.publications(), (d) => !from || d >= from)).sort((a, b) => a.date.localeCompare(b.date) || a.publishedAt.localeCompare(b.publishedAt));
    // How many people have started each one (Schedule → Unpublish says so).
    const runs = await repo.runCounts(list.map((p) => p.id));
    return c.json(list.map((p, i) => ({ ...p, runs: runs[i] })));
  });
  /** Schedule → Move to another day: the same publication and snapshot on a new day (server/publish.ts → movePublication). */
  const MoveBody = z.object({ date: IsoDate, today: IsoDate, idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) });
  app.post('/publications/:id/move', trainerOnly, async (c) => {
    const body = MoveBody.parse(await c.req.json());
    const id = Id.safeParse(c.req.param('id')).data;
    if (!id) return c.json(NOT_FOUND, 404);
    const r = await movePublication(repo, now(), { ...body, publicationId: id });
    if (!r.ok) return r.status === 404 ? c.json(NOT_FOUND, 404) : err(c, r.status, r.error);
    console.info(`[schedule] ${me(c).name} moved ${id} to ${body.date}`);
    const [runs] = await repo.runCounts([id]);
    return c.json({ ...r.publication, runs });
  });
  /**
   * Settings → Admin → Data and status → Start fresh (Luke, Dec 11 2026; one-time, before the reveal,
   * taken out after it). Clears every sent or scheduled workout except Annie's past cards, every draft
   * and every saved template. Trainer-only, and only with the typed confirmation.
   */
  const StartFreshBody = z.object({ confirm: z.literal('START FRESH') });
  app.post('/admin/start-fresh', trainerOnly, async (c) => {
    StartFreshBody.parse(await c.req.json());
    const r = await repo.startFresh((p) => p.id.startsWith('pub_card-'));
    console.info(`[admin] ${me(c).name} started fresh: ${r.workouts} sent workouts, ${r.drafts} drafts, ${r.templates} templates cleared`);
    return c.json(r);
  });
  /** "Publish again" from Past workouts: the same frozen workout, a new audience and day. */
  app.post('/publications/:id/republish', trainerOnly, async (c) => {
    const body = PublishBody.omit({ revision: true }).parse(await c.req.json());
    const bad = await unknownClass(body.audience);
    if (bad) return err(c, 400, bad);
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

  /**
   * The trainer's own templates (builder → ⋯ → Save as my template; Build → Your templates). Create, or
   * rename (the same id again): the server keeps the first createdAt and stamps updatedAt. Delete's Undo
   * puts the same template back. A template is never linked to a draft: starting from one copies it.
   */
  app.get('/templates', trainerOnly, async (c) => c.json(await repo.listTemplates()));
  app.put('/templates/:id', trainerOnly, async (c) => {
    const t = MyTemplate.parse(await c.req.json());
    if (t.id !== c.req.param('id')) return err(c, 400, 'Id mismatch');
    const before = await repo.getTemplate(t.id);
    const at = now().toISOString();
    return c.json(await repo.putTemplate({ ...t, createdAt: before?.createdAt ?? t.createdAt ?? at, updatedAt: at }));
  });
  app.delete('/templates/:id', trainerOnly, async (c) => {
    const id = Id.safeParse(c.req.param('id')).data;
    if (!id) return c.json(NOT_FOUND, 404);
    await repo.deleteTemplate(id);
    return c.json({ ok: true });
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
    ...(u.role === 'trainer' ? { trainer: true } : {}),
  });
  const roster = async () => (await repo.listUsers()).filter((u) => u.role === 'client').sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name));

  /** Issue a fresh one-use invite for `u`, replacing any earlier link, and email it (if email to clients is on). */
  async function issueInvite(c: C, u: User): Promise<{ user: User; inviteUrl: string; emailed: boolean }> {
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
    const inviteUrl = `${base}/#/invite/${token}`;
    // "Send email to clients" off (before launch): the invite exists and Annie can copy its link, but nothing is emailed.
    const emailed = await emailToClients();
    if (emailed) {
      await email.send({
        to: u.email,
        subject: 'Annie invited you to her workouts',
        text: `Hi ${u.name.split(' ')[0]},\n\nAnnie added you to her workout app. Open this link on your phone to join:\n\n${inviteUrl}\n\nNew to this? This guide shows, with pictures, how to put the app on your home screen (iPhone or Android):\n\n${HOME_SCREEN_GUIDE_URL}\n\nThe link to join is just for ${u.email} and works once, for ${config.inviteDays} days.`,
      });
    } else held('an invite', 'client');
    return { user: next, inviteUrl, emailed };
  }

  /**
   * Annie's people: the clients, then the trainers (Luke, Dec 10 2026: trainers appear with the clients
   * and can be put in a class). Trainers still see every workout; invites and removal stay with clients
   * here and with Settings → Admin → Trainers for trainers. The backup's `clients` stays clients only.
   */
  const people = async () => [...(await roster()), ...(await trainers()).filter((u) => u.joinedAt).sort((a, b) => a.name.localeCompare(b.name))];
  app.get('/clients', trainerOnly, async (c) => c.json((await people()).map(clientView)));
  /** Add someone to the roster and send their invite (a real send in production: Luke approves first). */
  app.post('/clients', trainerOnly, async (c) => {
    const body = NewClientBody.parse(await c.req.json());
    const addr = normalizeEmail(body.email);
    if (await repo.getUserByEmail(addr)) return err(c, 409, 'That email is already on the roster.');
    const u: User = { id: newId('u'), email: addr, name: body.name, role: 'client', inMainClass: true, createdAt: now().toISOString() };
    await repo.putUser(u);
    const r = await issueInvite(c, u);
    return c.json({ ...clientView(r.user), inviteUrl: r.inviteUrl, emailed: r.emailed }, 201);
  });
  /**
   * Edit a client's name or email (Luke, Dec 13 2026: trainers edit clients from the Clients page).
   * Nothing is sent. A joined client signs in with the new address next time; for one who hasn't
   * joined yet, the old invite link stops working (it was for the old address): Re-invite sends a new one.
   */
  app.put('/clients/:id', trainerOnly, async (c) => {
    const body = EditClientBody.parse(await c.req.json());
    const u = await repo.getUser(Id.parse(c.req.param('id')));
    if (!u || u.role !== 'client') return c.json(NOT_FOUND, 404);
    let next: User = { ...u, ...(body.name ? { name: body.name } : {}) };
    const addr = body.email ? normalizeEmail(body.email) : u.email;
    if (addr !== u.email) {
      if (await repo.getUserByEmail(addr)) return err(c, 409, 'That email is already on the roster.');
      next = { ...next, email: addr, ...(u.joinedAt ? {} : { inviteHash: undefined, inviteExpiresAt: undefined }) };
      await redis.del([keys.userByEmail(u.email), keys.code(u.email), keys.emailChange(u.id), keys.emailChangeAttempts(u.id), ...(!u.joinedAt && u.inviteHash ? [keys.invite(u.inviteHash)] : [])]);
    }
    await repo.putUser(next);
    console.info(`[clients] ${me(c).name} edited client ${u.id}${addr !== u.email ? ' (email changed)' : ''}`);
    return c.json(clientView(next));
  });

  /**
   * Remove a client: they're signed out and can't sign in, their invite link stops working, and they
   * come out of every class. Workouts already sent just to them stay in the schedule. Not undoable
   * (inviting them again makes a new account). Trainers are removed in Settings → Admin → Trainers.
   */
  app.delete('/clients/:id', trainerOnly, async (c) => {
    const u = await repo.getUser(Id.parse(c.req.param('id')));
    if (!u || u.role !== 'client') return c.json(NOT_FOUND, 404);
    await deleteUser(u);
    const s = await readSettings(redis, config);
    const classes = s.classes ?? [];
    if (classes.some((k) => k.memberIds.includes(u.id))) {
      await writeSettings(redis, { ...s, classes: classes.map((k) => ({ ...k, memberIds: k.memberIds.filter((m) => m !== u.id) })) }, me(c).name, now().toISOString());
    }
    console.info(`[clients] ${me(c).name} removed client ${u.id}`);
    return c.json({ ok: true });
  });

  app.post('/invites', trainerOnly, async (c) => {
    const { clientId } = ReinviteBody.parse(await c.req.json());
    const u = await repo.getUser(clientId);
    if (!u || u.role !== 'client') return c.json(NOT_FOUND, 404);
    if (u.joinedAt) return err(c, 409, 'Already joined.');
    const r = await issueInvite(c, u);
    return c.json({ ...clientView(r.user), inviteUrl: r.inviteUrl, emailed: r.emailed }, 201);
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

  // ── Settings → Admin (trainer only) ──

  /** Removes a person and what is theirs alone: their sign-in, pending codes, invite and assignment list. */
  async function deleteUser(u: User) {
    await redis.del([keys.user(u.id), keys.userByEmail(u.email), keys.emailChange(u.id), keys.emailChangeAttempts(u.id), keys.personPublications(u.id), keys.code(u.email), ...(u.inviteHash ? [keys.invite(u.inviteHash)] : [])]);
    await redis.srem(keys.users(), [u.id]);
  }

  const trainerView = (u: User, viewer: User) => ({ id: u.id, name: u.name, email: u.email, owner: isOwner(u), you: u.id === viewer.id });

  app.get('/settings', trainerOnly, async (c) => {
    const s = await readSettings(redis, config);
    return c.json({
      settings: s,
      trainers: (await trainers()).sort((a, b) => Number(isOwner(b)) - Number(isOwner(a)) || a.email.localeCompare(b.email)).map((u) => trainerView(u, me(c))),
      status: { version: deps.version ?? 'dev', store: deps.storeName ?? 'unknown', emailConfigured: !!deps.emailLive, appUrl: config.appUrl ?? new URL(c.req.url).origin },
    });
  });

  /** A warm-up or stretches routine logs as its items ("High Knees 20s, …"), not its whole JSON. */
  // …and the classes as their names and head counts ("6 am class (8)"), not everyone's ids.
  const logValue = (v: unknown) => (v && typeof v === 'object' && 'items' in v && Array.isArray(v.items)
    ? JSON.stringify((v.items as { name: string; seconds: number }[]).map((i) => `${i.name} ${i.seconds}s`).join(', '))
    : Array.isArray(v) && v.every((x) => x && typeof x === 'object' && 'memberIds' in x)
      ? JSON.stringify((v as { name: string; memberIds: string[] }[]).map((k) => `${k.name} (${k.memberIds.length})`).join(', '))
      : JSON.stringify(v));
  app.put('/settings', trainerOnly, async (c) => {
    const patch = AppSettingsPatch.parse(await c.req.json());
    const before = await readSettings(redis, config);
    const next = { ...before, ...patch };
    await writeSettings(redis, next, me(c).name, now().toISOString());
    for (const k of Object.keys(patch) as (keyof typeof patch)[]) {
      if (JSON.stringify(before[k]) !== JSON.stringify(next[k])) console.info(`[settings] ${me(c).name} changed ${k}: ${logValue(before[k])} → ${logValue(next[k])}`);
    }
    return c.json(next);
  });

  const TrainerBody = z.object({ email: EmailField, name: z.string().trim().max(120).optional() });
  /** Give someone Studio access. No email is sent: they sign in with a code. */
  app.post('/trainers', trainerOnly, async (c) => {
    const body = TrainerBody.parse(await c.req.json());
    const addr = normalizeEmail(body.email);
    const existing = await repo.getUserByEmail(addr);
    if (existing?.role === 'trainer') return err(c, 409, 'They already have trainer access.');
    const at = now().toISOString();
    const u: User = existing
      ? { ...existing, role: 'trainer', wasClient: true, joinedAt: existing.joinedAt ?? at, inviteHash: undefined, inviteExpiresAt: undefined }
      : { id: newId('u'), email: addr, name: body.name || addr.split('@')[0]!, role: 'trainer', inMainClass: false, createdAt: at, joinedAt: at };
    if (existing?.inviteHash) await redis.del([keys.invite(existing.inviteHash)]);
    await repo.putUser(u);
    console.info(`[trainers] ${me(c).name} gave trainer access to ${u.id}`);
    return c.json(trainerView(u, me(c)), 201);
  });

  /**
   * Rename a trainer (Luke, Dec 10 2026: Paul's owner account was created as "Annie"). Any trainer can
   * fix any trainer's name, owners included; nothing else about them changes and nothing is sent.
   */
  app.put('/trainers/:id', trainerOnly, async (c) => {
    const { name } = NameBody.parse(await c.req.json());
    const u = await repo.getUser(Id.parse(c.req.param('id')));
    if (!u || u.role !== 'trainer') return c.json(NOT_FOUND, 404);
    await repo.putUser({ ...u, name });
    console.info(`[trainers] ${me(c).name} renamed trainer ${u.id}`);
    return c.json(trainerView({ ...u, name }, me(c)));
  });

  /**
   * Take away Studio access. Owners (TRAINER_EMAILS) can't be removed here, nobody removes themselves,
   * and the last trainer stays. Someone who was a client before goes back to being one; anyone else
   * is removed. Either way their sessions end.
   */
  app.delete('/trainers/:id', trainerOnly, async (c) => {
    const u = await repo.getUser(Id.parse(c.req.param('id')));
    if (!u || u.role !== 'trainer') return c.json(NOT_FOUND, 404);
    if (isOwner(u)) return err(c, 403, 'Owners are set in Vercel (TRAINER_EMAILS) and can’t be removed here.');
    if (u.id === me(c).id) return err(c, 409, 'You can’t remove yourself.');
    if ((await trainers()).length <= 1) return err(c, 409, 'There must always be one trainer.');
    if (u.wasClient) await repo.putUser({ ...u, role: 'client', wasClient: undefined, sessionEpoch: (u.sessionEpoch ?? 0) + 1 });
    else await deleteUser(u);
    console.info(`[trainers] ${me(c).name} removed trainer access from ${u.id}`);
    return c.json({ ok: true });
  });

  /** "Send a test email to me": only to the trainer who asks, and only where real email is set up. */
  app.post('/settings/test-email', trainerOnly, async (c) => {
    if (!deps.emailLive) return err(c, 409, 'Email isn’t set up here (only the live app sends email).');
    const u = me(c);
    await email.send({ to: u.email, subject: 'Test email from Annie’s workout app', text: `Hi ${u.name.split(' ')[0]},\n\nThis is the test email you asked for in Settings. Sign-in codes and invites come from this same address.\n\nSent ${now().toISOString()}.` });
    console.info(`[settings] test email sent to ${u.id}`);
    return c.json({ ok: true, to: u.email });
  });

  /**
   * "Report a problem" (Studio only). Records when, where and which workout, and prints it to the
   * server log so it shows up in Vercel's logs next to any error from the same moment.
   */
  app.post('/problems', signedIn, async (c) => {
    const body = ProblemBody.parse(await c.req.json());
    // Clients can report too (Settings → App); twenty a day each is plenty.
    const rate = keys.codeRate(`problem:${me(c).id}`);
    const n = await redis.incr(rate);
    if (n === 1) await redis.expire(rate, 24 * 3600);
    if (n > 20) return err(c, 429, 'Too many reports today. Try again tomorrow.');
    const report = { id: newId('prob'), at: now().toISOString(), by: me(c).name, role: me(c).role, ...body };
    await redis.set(keys.problem(report.id), JSON.stringify(report), { ex: 90 * 24 * 3600 });
    await redis.sadd(keys.problems(), [report.id]);
    console.warn('[problem-report]', JSON.stringify(report));
    return c.json(report, 201);
  });

  /** Full JSON backup. No sessions, codes or invite tokens: nothing that signs anyone in. */
  app.get('/export', trainerOnly, async (c) => {
    c.header('Content-Disposition', `attachment; filename="${backupName(localDate(now()))}"`);
    return c.json(await backupBody());
  });

  /** The automatic nightly backups (Settings → Data and status): what's kept, newest first. */
  app.get('/backups', trainerOnly, async (c) => {
    const store = deps.backups;
    if (!store) return c.json({ enabled: false, last: null, files: [] });
    const raw = await redis.get(keys.backupLast());
    const last = raw === null ? null : parseStored(BackupLast, raw, keys.backupLast());
    return c.json({ enabled: true, last, files: await store.list() });
  });

  /** One nightly backup, as a download. Only names the app itself gives a backup. */
  app.get('/backups/:name', trainerOnly, async (c) => {
    const name = c.req.param('name');
    if (!deps.backups || !BACKUP_NAME.test(name)) return c.json(NOT_FOUND, 404);
    const body = await deps.backups.get(name);
    if (body === null) return c.json(NOT_FOUND, 404);
    c.header('Content-Disposition', `attachment; filename="${name}"`);
    c.header('Cache-Control', 'no-store');
    return c.body(body, 200, { 'Content-Type': 'application/json' });
  });

  async function backupBody() {
    return {
      app: 'annie-workout-app',
      format: 1,
      exportedAt: now().toISOString(),
      exercises: await repo.listExercises(),
      artReviews: await repo.listArtReviews(),
      workouts: await repo.listWorkouts(),
      // Since Dec 2026 (Save as my template). Older backups don't have it.
      templates: await repo.listTemplates(),
      publications: await repo.listPublications(keys.publications()),
      clients: (await roster()).map(clientView),
      // Since Settings (Dec 2026). Older backups don't have these; reading one keeps the defaults.
      settings: await readSettings(redis, config),
      trainers: (await trainers()).map((u) => ({ email: u.email, name: u.name, owner: isOwner(u) })),
    };
  }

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
      if (deps.backups instanceof MemoryBackupStore) deps.backups.clear();
      ready = null;
      // Today's date on the server follows the test's pinned day, keeping the real time of day.
      devShiftMs = 0;
      if (body.today) { const real = deps.now(); devShiftMs = new Date(`${body.today}T12:00:00`).getTime() - new Date(`${localDate(real)}T12:00:00`).getTime(); }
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
      return c.json(await meFull(u));
    });
    dev.get('/outbox', (c) => c.json(email instanceof MemoryOutbox ? email.sent : []));
    app.route('/dev', dev);
  }

  return app;
}
