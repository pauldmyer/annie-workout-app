import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { localDate } from '../shared/dates';
import { CIRCUITS } from '../shared/templates';
import { templateFrom } from '../shared/builder-tools';
import { configFromEnv } from './config';
import { keys } from './db/keys';
import { Repo } from './db/repo';
import { readSettings } from './settings';
import { codeIn, inviteAndJoin, inviteTokenIn, makeServer, signIn, TRAINER_EMAIL, type Agent, type Server } from './test-kit';

// Settings (Studio → Settings, everyone's Settings tab): every rule is the server's.

let s: Server;
let annie: Agent;
let logs: string[];

beforeEach(async () => {
  s = makeServer();
  annie = await signIn(s, TRAINER_EMAIL);
  logs = [];
  for (const level of ['info', 'warn'] as const) vi.spyOn(console, level).mockImplementation((...a: unknown[]) => { logs.push(a.join(' ')); });
});
afterEach(() => { vi.restoreAllMocks(); });

const emailsTo = (to: string) => s.outbox.sent.filter((e) => e.to === to);
const switchEmail = (on: boolean) => annie.put('/api/settings', { emailToClients: on });

describe('settings: stored, trainer-only, old data loads', () => {
  test('defaults, then a trainer changes them; clients can neither read nor change them', async () => {
    const r = await annie.get('/api/settings');
    expect(r.status).toBe(200);
    expect(r.body.settings).toEqual({
      emailToClients: true, // dev/test default; production starts OFF (below)
      artVisibility: 'all-except-changes-requested',
      contactEmail: TRAINER_EMAIL,
      classSchedule: { days: [], time: null }, // no class days assumed until a trainer sets them
      clientsSeeUpcoming: 'this-week',
      classWorkouts: 'everyone', // Luke, Dec 10 2026: everyone sees every class's workouts
      workoutDefaults: { work: 45, rest: 15 },
      // The built-in warm-up (8 moves × 0:20, then a 1:00 break), off on Fridays, and the 14 stretches.
      warmup: expect.objectContaining({ name: 'Warm-up', preset: 'warm-up', items: expect.any(Array) }),
      warmupOnFriday: true, // Paul, Dec 11 2026
      stretches: expect.objectContaining({ items: expect.any(Array) }),
      timerDefaults: { countdownSeconds: 3, countdownStyle: 'beeps' },
    });
    expect(r.body.status).toMatchObject({ store: 'unknown', emailConfigured: false, version: 'dev' });

    const maya = (await inviteAndJoin(s, annie, 'Maya', 'maya@test.example')).agent;
    expect((await maya.get('/api/settings')).status).toBe(403);
    expect((await maya.put('/api/settings', { artVisibility: 'approved-only' })).status).toBe(403);

    const put = await annie.put('/api/settings', { artVisibility: 'approved-only', workoutDefaults: { work: 40, rest: 20 } });
    expect(put.body).toMatchObject({ artVisibility: 'approved-only', workoutDefaults: { work: 40, rest: 20 }, emailToClients: true });
    expect((await annie.get('/api/settings')).body.settings.artVisibility).toBe('approved-only');
    expect(logs.some((l) => l.includes('[settings]') && l.includes('artVisibility'))).toBe(true);
  });

  test('the warm-up and stretches for new workouts: built-in until changed, kept, logged by item, and stable between reads', async () => {
    const first = (await annie.get('/api/settings')).body.settings;
    expect(first.warmup.items.map((i: { name: string; seconds: number }) => `${i.name} ${i.seconds}`)).toEqual([
      'High Knees 20', 'Bodyweight Squat 20', 'Bird Dog 20', 'Walk-Outs 20', 'Jumping Jacks 20', 'Front Lunge Twist 20', 'Cross Body Toe Touch 20', 'Squat Jumps 20', 'Break 60',
    ]);
    expect(first.stretches.items).toHaveLength(14);
    expect((await annie.get('/api/settings')).body.settings).toEqual(first); // same ids every read: an open page sees no change
    const warmup = { ...first.warmup, items: [first.warmup.items[4], { id: 'it_new', name: 'Arm Circles', kind: 'work', seconds: 30 }] };
    const put = await annie.put('/api/settings', { warmup, warmupOnFriday: true });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ warmup: { items: [{ name: 'Jumping Jacks', exerciseId: 'jumping-jacks' }, { name: 'Arm Circles', seconds: 30 }] }, warmupOnFriday: true });
    expect((await annie.get('/api/settings')).body.settings.warmup.items).toHaveLength(2);
    expect(logs.some((l) => l.includes('changed warmup:') && l.includes('"Jumping Jacks 20s, Arm Circles 30s"'))).toBe(true);
    expect((await annie.put('/api/settings', { warmup: { ...warmup, items: [{ id: 'x', name: 'Bad', kind: 'work', seconds: -5 }] } })).status).toBe(400);
  });

  test('bad values are refused', async () => {
    expect((await annie.put('/api/settings', { artVisibility: 'everything' })).status).toBe(400);
    expect((await annie.put('/api/settings', { timerDefaults: { countdownSeconds: 7, countdownStyle: 'beeps' } })).status).toBe(400);
    expect((await annie.put('/api/settings', { somethingElse: true })).status).toBe(400);
    expect((await annie.put('/api/settings', { contactEmail: 'not an email' })).status).toBe(400);
  });

  test('a database from before Settings (no document, or only some fields) loads with the defaults', async () => {
    expect((await readSettings(s.redis, s.config)).artVisibility).toBe('all-except-changes-requested');
    await s.redis.set(keys.settings(), JSON.stringify({ artVisibility: 'approved-only' }));
    expect(await readSettings(s.redis, s.config)).toMatchObject({ artVisibility: 'approved-only', emailToClients: true, workoutDefaults: { work: 45, rest: 15 } });
  });

  test('production starts with email to clients OFF; trial versions and development ON', () => {
    const base = { AUTH_SECRET: 'x'.repeat(40), APP_URL: 'https://app.example', TRAINER_EMAILS: 'a@example.com' };
    expect(configFromEnv({ ...base, VERCEL_ENV: 'production' }).emailToClientsDefault).toBe(false);
    expect(configFromEnv({ ...base, VERCEL_ENV: 'preview', DEMO_MODE: '1' }).emailToClientsDefault).toBe(true);
    expect(configFromEnv({}).emailToClientsDefault).toBe(true);
  });

  test('the backup carries the settings and the trainer list', async () => {
    await annie.put('/api/settings', { artVisibility: 'approved-only' });
    const b = (await annie.get('/api/export')).body;
    expect(b.settings.artVisibility).toBe('approved-only');
    expect(b.trainers).toEqual([{ email: TRAINER_EMAIL, name: 'Annie', owner: true }]);
  });
});

describe('the email switch ("Send email to clients")', () => {
  test('off by default in production: a server built that way sends nothing to clients from the start', async () => {
    const prod = makeServer({ emailToClientsDefault: false });
    const a = await signIn(prod, TRAINER_EMAIL); // trainers still get their code
    const created = await a.post('/api/clients', { name: 'Rae', email: 'rae@test.example' });
    expect(created.status).toBe(201);
    expect(created.body.emailed).toBe(false);
    expect(prod.outbox.sent.filter((e) => e.to === 'rae@test.example')).toEqual([]);
  });

  test('off: only trainers get sign-in codes; invites are made and copied, never emailed; it is logged', async () => {
    const { agent: maya } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    await maya.post('/api/auth/logout');
    expect((await switchEmail(false)).body.emailToClients).toBe(false);

    // A joined client asks for a code: the same answer as anyone, and no email.
    const before = s.outbox.sent.length;
    const ask = await s.agent().post('/api/auth/code', { email: 'maya@test.example' });
    expect(ask.status).toBe(200);
    expect(ask.body).toEqual({ ok: true });
    expect(s.outbox.sent.length).toBe(before);

    // A trainer still gets theirs.
    await s.agent().post('/api/auth/code', { email: TRAINER_EMAIL });
    expect(s.outbox.last(TRAINER_EMAIL)!.subject).toMatch(/sign-in code/);

    // Inviting: the client exists, the link comes back to copy, nothing is emailed.
    const created = await annie.post('/api/clients', { name: 'Rae', email: 'rae@test.example' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ status: 'invited', emailed: false });
    expect(created.body.inviteUrl).toMatch(/#\/invite\/[A-Za-z0-9_-]+$/);
    expect(emailsTo('rae@test.example')).toEqual([]);
    const again = await annie.post('/api/invites', { clientId: created.body.id });
    expect(again.body.emailed).toBe(false);
    expect(emailsTo('rae@test.example')).toEqual([]);

    // The invite page can't send a code either, and says so; the one-code iPhone path gets no code.
    const token = inviteTokenIn(again.body.inviteUrl)!;
    const accept = await s.agent().post(`/api/invites/${token}/accept`, { email: 'rae@test.example' });
    expect(accept.status).toBe(409);
    expect(accept.body.error).toMatch(/isn’t sending emails yet/);
    await s.agent().post('/api/auth/code', { email: 'rae@test.example' });
    expect(emailsTo('rae@test.example')).toEqual([]);

    expect(logs.filter((l) => l.includes('[email-switch] off')).length).toBeGreaterThanOrEqual(4);
    expect(logs.join('\n')).not.toContain('rae@test.example'); // the log says what was held, not to whom
  });

  test('on: the same invite is emailed and the client joins', async () => {
    await switchEmail(false);
    await switchEmail(true);
    const { agent } = await inviteAndJoin(s, annie, 'Rae', 'rae@test.example');
    expect((await agent.get('/api/me')).body.name).toBe('Rae');
  });

  test('"Contact Annie" reaches clients only while email to clients is on', async () => {
    const { agent: maya } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    expect((await maya.get('/api/me')).body.app.contactEmail).toBe(TRAINER_EMAIL);
    await switchEmail(false);
    expect((await maya.get('/api/me')).body.app.contactEmail).toBeNull();
  });
});

describe('picture visibility (Settings → Admin → Pictures)', () => {
  test('every signed-in app gets the stored setting; only trainers change it', async () => {
    const { agent: maya } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    expect((await maya.get('/api/me')).body.app.artVisibility).toBe('all-except-changes-requested');
    await annie.put('/api/settings', { artVisibility: 'approved-only' });
    expect((await maya.get('/api/me')).body.app).toEqual({ artVisibility: 'approved-only', contactEmail: TRAINER_EMAIL, timerDefaults: { countdownSeconds: 3, countdownStyle: 'beeps' } });
    expect((await maya.put('/api/settings', { artVisibility: 'all-except-changes-requested' })).status).toBe(403);
    expect((await maya.get('/api/me')).body.app.artVisibility).toBe('approved-only');
  });
});

describe('trainers', () => {
  test('owners are listed and kept; adding a trainer sends no email; they sign in with a code', async () => {
    const list = (await annie.get('/api/settings')).body.trainers;
    expect(list).toEqual([expect.objectContaining({ email: TRAINER_EMAIL, owner: true, you: true })]);

    const before = s.outbox.sent.length;
    const added = await annie.post('/api/trainers', { email: ' Paul@Test.Example ', name: 'Paul' });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ email: 'paul@test.example', owner: false });
    expect(s.outbox.sent.length).toBe(before); // nothing emailed
    expect((await annie.post('/api/trainers', { email: 'paul@test.example' })).status).toBe(409);

    await switchEmail(false); // trainers still get codes with the switch off
    const paul = await signIn(s, 'paul@test.example');
    expect((await paul.get('/api/me')).body).toMatchObject({ role: 'trainer', owner: false });
    expect((await paul.get('/api/workouts')).status).toBe(200);
  });

  test('nobody removes an owner or themselves; removing a trainer ends their sessions', async () => {
    const paulId = (await annie.post('/api/trainers', { email: 'paul@test.example', name: 'Paul' })).body.id;
    const annieId = (await annie.get('/api/me')).body.id;
    const paul = await signIn(s, 'paul@test.example');
    expect((await paul.del(`/api/trainers/${annieId}`)).status).toBe(403); // owner
    expect((await paul.del(`/api/trainers/${paulId}`)).status).toBe(409); // himself
    expect((await annie.del(`/api/trainers/${annieId}`)).status).toBe(403);

    expect((await annie.del(`/api/trainers/${paulId}`)).status).toBe(200);
    expect((await paul.get('/api/workouts')).status).toBe(401);
    expect((await annie.get('/api/settings')).body.trainers).toHaveLength(1);
    // Gone, not turned into a client: no code for that address any more.
    const before = s.outbox.sent.length;
    await s.agent().post('/api/auth/code', { email: 'paul@test.example' });
    expect(s.outbox.sent.length).toBe(before);
  });

  test('any trainer renames any trainer, an owner included; only the name changes and nothing is sent', async () => {
    const annieId = (await annie.get('/api/me')).body.id;
    await annie.post('/api/trainers', { email: 'paul@test.example' });
    const paul = await signIn(s, 'paul@test.example');
    const before = s.outbox.sent.length;
    // An owner created as "Annie" gets fixed by another trainer (Luke, Dec 10 2026).
    const r = await paul.put(`/api/trainers/${annieId}`, { name: '  Annie Myer ' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: annieId, name: 'Annie Myer', email: TRAINER_EMAIL, owner: true, you: false });
    expect((await annie.get('/api/me')).body).toMatchObject({ name: 'Annie Myer', email: TRAINER_EMAIL, role: 'trainer' });
    expect((await annie.get('/api/workouts')).status).toBe(200); // still signed in
    expect(s.outbox.sent.length).toBe(before);
    expect((await paul.put(`/api/trainers/${annieId}`, { name: '   ' })).status).toBe(400);
    // Not a trainer (or no one): the same 404.
    const { id: mayaId } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    expect((await annie.put(`/api/trainers/${mayaId}`, { name: 'X' })).status).toBe(404);
    expect((await annie.put('/api/trainers/u_nobody', { name: 'X' })).status).toBe(404);
  });

  test('trainers are listed with the clients and can be put in a class; they still can’t be re-invited', async () => {
    const paulId = (await annie.post('/api/trainers', { email: 'paul@test.example', name: 'Paul' })).body.id;
    const { id: mayaId } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const list = (await annie.get('/api/clients')).body as { id: string; trainer?: boolean; status: string }[];
    expect(list.find((c) => c.id === mayaId)?.trainer).toBeUndefined();
    expect(list.find((c) => c.id === paulId)).toMatchObject({ trainer: true, status: 'joined' });
    expect(list.filter((c) => c.trainer)).toHaveLength(2); // Annie and Paul
    const put = await annie.put('/api/settings', { classes: [{ id: 'cls_a', name: '6 am class', time: '06:00', memberIds: [mayaId, paulId] }] });
    expect(put.status).toBe(200);
    expect(put.body.classes[0].memberIds).toEqual([mayaId, paulId]);
    expect((await annie.post('/api/invites', { clientId: paulId })).status).toBe(404); // trainers aren't invited
    // The backup's client list stays clients only.
    expect((await annie.get('/api/export')).body.clients.map((c: { id: string }) => c.id)).toEqual([mayaId]);
  });

  test('a client given trainer access goes back to being a client when it is removed', async () => {
    const { agent: maya, id } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    expect((await annie.post('/api/trainers', { email: 'maya@test.example' })).status).toBe(201);
    expect((await maya.get('/api/workouts')).status).toBe(200); // same session, now a trainer
    // Still listed with the clients, now as a trainer (Luke, Dec 10 2026), so a class can keep them.
    expect((await annie.get('/api/clients')).body.find((c: { id: string }) => c.id === id)).toMatchObject({ trainer: true });

    await annie.del(`/api/trainers/${id}`);
    expect((await maya.get('/api/me')).status).toBe(401); // signed out everywhere
    const back = await signIn(s, 'maya@test.example');
    expect((await back.get('/api/me')).body.role).toBe('client');
    expect((await back.get('/api/workouts')).status).toBe(403);
    expect((await annie.get('/api/clients')).body.map((c: { id: string }) => c.id)).toContain(id);
  });

  test('the last trainer can never be removed or delete their account', async () => {
    const solo = makeServer({ trainerEmails: [] });
    const repo = new Repo(solo.redis);
    const at = new Date(solo.now()).toISOString();
    for (const [id, email] of [['u_t1', 't1@test.example'], ['u_t2', 't2@test.example']]) {
      await repo.putUser({ id: id!, email: email!, name: id!, role: 'trainer', inMainClass: false, createdAt: at, joinedAt: at });
    }
    const t1 = await signIn(solo, 't1@test.example');
    expect((await t1.del('/api/trainers/u_t2')).status).toBe(200);
    expect((await t1.del('/api/trainers/u_t1')).status).toBe(409);
    const del = await t1.post('/api/me/delete', { confirm: true });
    expect(del.status).toBe(409);
    expect(del.body.error).toMatch(/last trainer/);
  });
});

describe('my account', () => {
  test('display name', async () => {
    const { agent } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    expect((await agent.put('/api/me', { name: '  Maya R.  ' })).body.name).toBe('Maya R.');
    expect((await agent.get('/api/me')).body.name).toBe('Maya R.');
    expect((await agent.put('/api/me', { name: '' })).status).toBe(400);
    expect((await s.agent().put('/api/me', { name: 'Nobody' })).status).toBe(401);
  });

  test('email change: a code to the NEW address; the old one works until it is typed in', async () => {
    const { agent } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    expect((await agent.post('/api/me/email', { email: 'maya.new@test.example' })).status).toBe(200);
    const mail = s.outbox.last('maya.new@test.example')!;
    expect(mail.subject).toMatch(/confirms your new email/);

    // Not yet: the old address still signs in, the new one doesn't.
    await signIn(s, 'maya@test.example');
    let before = s.outbox.sent.length;
    await s.agent().post('/api/auth/code', { email: 'maya.new@test.example' });
    expect(s.outbox.sent.length).toBe(before);

    expect((await agent.post('/api/me/email/verify', { code: '000000' })).status).toBe(401);
    const ok = await agent.post('/api/me/email/verify', { code: codeIn(mail.text) });
    expect(ok.status).toBe(200);
    expect(ok.body.email).toBe('maya.new@test.example');

    // Now the new one signs in and the old one gets nothing.
    await signIn(s, 'maya.new@test.example');
    before = s.outbox.sent.length;
    await s.agent().post('/api/auth/code', { email: 'maya@test.example' });
    expect(s.outbox.sent.length).toBe(before);
    expect((await annie.get('/api/clients')).body[0].email).toBe('maya.new@test.example');
  });

  test('email change: an address in use gets no code; owners and the switch say no', async () => {
    const { agent: maya } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    await inviteAndJoin(s, annie, 'Jordan', 'jordan@test.example');
    const before = s.outbox.sent.length;
    expect((await maya.post('/api/me/email', { email: 'jordan@test.example' })).body).toEqual({ ok: true });
    expect(s.outbox.sent.length).toBe(before);
    expect((await maya.post('/api/me/email/verify', { code: '123456' })).status).toBe(401);

    expect((await annie.post('/api/me/email', { email: 'annie.new@test.example' })).status).toBe(403); // owner

    await switchEmail(false);
    const held = await maya.post('/api/me/email', { email: 'maya.new@test.example' });
    expect(held.status).toBe(409);
    expect(emailsTo('maya.new@test.example')).toEqual([]);
  });

  test('sign out of all devices ends every session of that person only', async () => {
    const { agent: phone } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const laptop = await signIn(s, 'maya@test.example');
    expect((await laptop.get('/api/me')).status).toBe(200);
    expect((await phone.post('/api/auth/logout-everywhere')).status).toBe(200);
    expect((await phone.get('/api/me')).status).toBe(401);
    expect((await laptop.get('/api/me')).status).toBe(401);
    expect((await annie.get('/api/me')).status).toBe(200); // other people stay signed in
    const again = await signIn(s, 'maya@test.example');
    expect((await again.get('/api/me')).status).toBe(200);
  });

  test('delete my account: confirmed, then gone with their own data; owners can’t', async () => {
    const { agent: maya, id } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const pub = await annie.put('/api/workouts/w_jfy', { ...(await import('../shared/templates')).CIRCUITS[0]!.build(), id: 'w_jfy' });
    await annie.post('/api/workouts/w_jfy/publish', { audience: { type: 'person', clientId: id }, date: '2026-12-07', idempotencyKey: 'jfy-1' });
    expect(pub.status).toBe(200);
    expect(await s.redis.smembers(keys.personPublications(id))).toHaveLength(1);

    expect((await maya.post('/api/me/delete', {})).status).toBe(400); // must confirm
    expect((await maya.post('/api/me/delete', { confirm: true })).status).toBe(200);
    expect((await maya.get('/api/me')).status).toBe(401);
    expect((await annie.get('/api/clients')).body.filter((c: { trainer?: boolean }) => !c.trainer)).toEqual([]); // only Annie, a trainer, is left
    expect(await s.redis.smembers(keys.personPublications(id))).toEqual([]);
    const before = s.outbox.sent.length;
    await s.agent().post('/api/auth/code', { email: 'maya@test.example' });
    expect(s.outbox.sent.length).toBe(before);

    const owner = await annie.post('/api/me/delete', { confirm: true });
    expect(owner.status).toBe(403);
    expect((await annie.get('/api/me')).status).toBe(200);
  });

  test('a client can report a problem, a limited number of times a day', async () => {
    const { agent } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const r = await agent.post('/api/problems', { note: 'The timer froze', screen: '#/settings' });
    expect(r.status).toBe(201);
    expect(r.body.role).toBe('client');
    for (let i = 0; i < 19; i++) await agent.post('/api/problems', { note: 'x', screen: '#/settings' });
    expect((await agent.post('/api/problems', { note: 'x', screen: '#/settings' })).status).toBe(429);
  });
});

describe('send a test email to me', () => {
  test('refused where email isn’t set up; otherwise only to the trainer who asks', async () => {
    expect((await annie.post('/api/settings/test-email')).status).toBe(409);
    const live = makeServer({}, { emailLive: true });
    const a = await signIn(live, TRAINER_EMAIL);
    const before = live.outbox.sent.length;
    const r = await a.post('/api/settings/test-email');
    expect(r.body).toEqual({ ok: true, to: TRAINER_EMAIL });
    expect(live.outbox.sent.slice(before).map((e) => e.to)).toEqual([TRAINER_EMAIL]);
    expect((await a.get('/api/settings')).body.status.emailConfigured).toBe(true);
  });
});

describe('the Studio welcome (once per account)', () => {
  test('a trainer sees it until they finish or skip it; then never again, on any device; clients never', async () => {
    expect((await annie.get('/api/me')).body.welcomed).toBe(false);
    const sentBefore = s.outbox.sent.length;
    const r = await annie.post('/api/me/welcomed', {});
    expect(r.status).toBe(200);
    expect(r.body.welcomed).toBe(true);
    expect(s.outbox.sent.length).toBe(sentBefore); // sends nothing to anyone
    const laptop = await signIn(s, TRAINER_EMAIL); // another device, same account
    expect((await laptop.get('/api/me')).body.welcomed).toBe(true);
    expect((await annie.post('/api/me/welcomed', {})).body.welcomed).toBe(true); // idempotent

    const maya = (await inviteAndJoin(s, annie, 'Maya', 'maya@test.example')).agent;
    expect((await maya.get('/api/me')).body.welcomed).toBeUndefined();
    expect((await maya.post('/api/me/welcomed', {})).status).toBe(403);
    expect((await s.agent().post('/api/me/welcomed', {})).status).toBe(401);
  });
});

// Settings → Admin → Data and status → Start fresh (Luke, Dec 11 2026; one-time, before the reveal).
describe('start fresh', () => {
  test('clears sent workouts (not her past cards), who started them, drafts and saved templates; keeps everything else', async () => {
    s = makeServer({ seedPastCards: true });
    annie = await signIn(s, TRAINER_EMAIL);
    const { id: mayaId, agent: maya } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const today = localDate(s.now());
    await annie.put('/api/settings', { classes: [{ id: 'cls_a', name: '6:15 Crew', time: '06:15', memberIds: [] }] });
    const draft = (await annie.put(`/api/workouts/${CIRCUITS[0]!.key}-1`, { ...CIRCUITS[0]!.build(), id: `${CIRCUITS[0]!.key}-1` })).body;
    const cls = (await annie.post(`/api/workouts/${draft.id}/publish`, { audience: { type: 'class' }, date: today, idempotencyKey: 'k-c' })).body;
    const mine = (await annie.post(`/api/publications/${cls.id}/republish`, { audience: { type: 'person', clientId: mayaId }, date: today, idempotencyKey: 'k-m' })).body;
    expect((await maya.post(`/api/publications/${cls.id}/started`)).status).toBe(200);
    const tpl = templateFrom(draft, 'Mine', s.now());
    expect((await annie.put(`/api/templates/${tpl.id}`, tpl)).status).toBe(200);
    expect((await annie.get('/api/templates')).body).toHaveLength(1);
    const before = (await annie.get('/api/publications')).body as { id: string }[];
    const cards = before.filter((p) => p.id.startsWith('pub_card-')).map((p) => p.id).sort();
    expect(cards).toHaveLength(5);
    const exercises = (await annie.get('/api/exercises')).body.length;

    // Clients can't, and the typed confirmation is required.
    expect((await maya.post('/api/admin/start-fresh', { confirm: 'START FRESH' })).status).toBe(403);
    expect((await annie.post('/api/admin/start-fresh', { confirm: 'yes' })).status).toBe(400);

    const r = await annie.post('/api/admin/start-fresh', { confirm: 'START FRESH' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ workouts: 2, templates: 1 });
    expect(r.body.drafts).toBeGreaterThanOrEqual(1);
    expect(logs.some((l) => l.includes('[admin]') && l.includes('started fresh'))).toBe(true);

    const after = (await annie.get('/api/publications')).body as { id: string }[];
    expect(after.map((p) => p.id).sort()).toEqual(cards);
    expect((await annie.get('/api/workouts')).body).toEqual([]);
    expect((await annie.get('/api/templates')).body).toEqual([]);
    expect((await annie.get(`/api/publications/${mine.id}`)).status).toBe(404);
    expect(await s.redis.get(keys.publicationRunCount(cls.id))).toBeNull();
    // Today: nothing but her past cards (as recent class workouts); Maya's own workout is gone.
    const t = (await maya.get(`/api/today?date=${today}`)).body;
    expect(t.mine).toEqual([]);
    expect(t.class.every((p: { id: string }) => p.id.startsWith('pub_card-'))).toBe(true);
    // Everything else stays: people, exercises, settings and classes.
    expect((await annie.get('/api/clients')).body.some((c: { id: string }) => c.id === mayaId)).toBe(true);
    expect((await annie.get('/api/exercises')).body).toHaveLength(exercises);
    expect((await annie.get('/api/settings')).body.settings.classes[0].name).toBe('6:15 Crew');
  });
});
