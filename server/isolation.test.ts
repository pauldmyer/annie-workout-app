import { beforeEach, describe, expect, test } from 'vitest';
import { localDate } from '../shared/dates';
import { CIRCUITS, formatA } from '../shared/templates';
import type { Publication, Workout } from '../shared/types';
import { codeIn, inviteAndJoin, inviteTokenIn, makeServer, signIn, TRAINER_EMAIL, type Agent, type Server } from './test-kit';

// Role isolation, docs/acceptance-tests.md R2–R6. Written before any UI wiring.
// Every request uses a real session cookie obtained through the email-code flow.

const DAY = 24 * 3600 * 1000;

interface World {
  s: Server;
  annie: Agent;
  maya: { agent: Agent; id: string };
  jordan: { agent: Agent; id: string };
  draft: Workout;
  secretDraft: Workout;
  cls: Publication;
  mayaPub: Publication;
  gone: Publication;
}

async function world(): Promise<World> {
  const s = makeServer();
  const annie = await signIn(s, TRAINER_EMAIL);
  const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
  const jordan = await inviteAndJoin(s, annie, 'Jordan Test', 'jordan@test.example');
  const today = localDate(s.now());

  const save = async (w: Workout) => (await annie.put(`/api/workouts/${w.id}`, w)).body as Workout;
  const publish = async (w: Workout, audience: Publication['audience'], key: string) =>
    (await annie.post(`/api/workouts/${w.id}/publish`, { audience, date: today, idempotencyKey: key })).body as Publication;

  const draft = await save(CIRCUITS[0]!.build());
  const secret = formatA();
  secret.title = 'Secret draft nobody should see';
  const secretDraft = await save(secret);
  const cls = await publish(draft, { type: 'class' }, 'k-class');
  const mayaPub = await publish(draft, { type: 'person', clientId: maya.id }, 'k-maya');
  const gone = await publish(draft, { type: 'class' }, 'k-gone');
  await annie.post(`/api/publications/${gone.id}/unpublish`);
  return { s, annie, maya, jordan, draft, secretDraft, cls, mayaPub, gone };
}

let w: World;
beforeEach(async () => { w = await world(); });

const ids = (list: { id: string }[]) => list.map((p) => p.id).sort();

describe('R2: one client never sees another client’s workout', () => {
  test('Today lists the class workout and your own, and nothing else', async () => {
    const j = await w.jordan.agent.get('/api/today');
    expect(j.status).toBe(200);
    expect(ids(j.body.class)).toEqual([w.cls.id]);
    expect(j.body.mine).toEqual([]);

    const m = await w.maya.agent.get('/api/today');
    expect(ids(m.body.class)).toEqual([w.cls.id]);
    expect(ids(m.body.mine)).toEqual([w.mayaPub.id]);
  });

  test('a direct link to someone else’s workout is exactly "not found"', async () => {
    const missing = await w.jordan.agent.get('/api/publications/pub_does_not_exist');
    const notYours = await w.jordan.agent.get(`/api/publications/${w.mayaPub.id}`);
    const unpublished = await w.jordan.agent.get(`/api/publications/${w.gone.id}`);
    expect(missing.status).toBe(404);
    for (const r of [notYours, unpublished]) {
      expect(r.status).toBe(missing.status);
      expect(r.text).toBe(missing.text);
      expect(r.headers.get('content-type')).toBe(missing.headers.get('content-type'));
    }
    expect((await w.maya.agent.get(`/api/publications/${w.mayaPub.id}`)).status).toBe(200);
    expect((await w.jordan.agent.get(`/api/publications/${w.cls.id}`)).status).toBe(200);
  });

  test('R6: unpublishing removes it from Today on the next load', async () => {
    await w.annie.post(`/api/publications/${w.cls.id}/unpublish`);
    expect((await w.jordan.agent.get('/api/today')).body.class).toEqual([]);
    expect((await w.jordan.agent.get(`/api/publications/${w.cls.id}`)).status).toBe(404);
  });
});

describe('R3: a client cookie gets nothing from the Studio', () => {
  const studioCalls = (x: World): [string, string, unknown?][] => [
    ['GET', '/api/workouts'],
    ['GET', `/api/workouts/${x.draft.id}`],
    ['GET', `/api/workouts/${x.secretDraft.id}`],
    ['GET', '/api/workouts/w_does_not_exist'],
    ['PUT', `/api/workouts/${x.draft.id}`, { ...x.draft, title: 'Hacked' }],
    ['PUT', '/api/workouts/w_new', { ...x.draft, id: 'w_new', revision: 0 }],
    ['DELETE', `/api/workouts/${x.draft.id}`, {}],
    ['POST', `/api/workouts/${x.draft.id}/publish`, { audience: { type: 'class' }, date: '2026-12-08', idempotencyKey: 'client-try' }],
    ['GET', '/api/publications'],
    ['POST', `/api/publications/${x.cls.id}/unpublish`, {}],
    ['POST', `/api/publications/${x.mayaPub.id}/unpublish`, {}],
    ['POST', `/api/publications/${x.cls.id}/republish`, { audience: { type: 'class' }, date: '2026-12-09', idempotencyKey: 'client-repeat' }],
    ['POST', `/api/publications/${x.mayaPub.id}/republish`, { audience: { type: 'person', clientId: x.jordan.id }, date: '2026-12-09', idempotencyKey: 'client-steal' }],
    ['GET', '/api/exercises'],
    ['PUT', '/api/exercises/curl', { id: 'curl', name: 'Hacked', aliases: [], groups: [], focus: '', equipment: [], cue: '', source: '' }],
    ['GET', '/api/clients'],
    ['POST', '/api/clients', { name: 'Eve', email: 'eve@test.example' }],
    ['POST', '/api/invites', { clientId: x.jordan.id }],
    ['GET', '/api/export'],
    // The trainer's own templates (Dec 2026)
    ['GET', '/api/templates'],
    ['PUT', '/api/templates/tpl_x', { id: 'tpl_x', name: 'Hacked', workout: { focus: [], work: 45, rest: 15, sections: [{ id: 's', name: 'Set 1', kind: 'circuit', rounds: 2, moves: [], after: null }], closing: null }, createdAt: '2026-12-07T15:00:00Z', updatedAt: '2026-12-07T15:00:00Z' }],
    ['DELETE', '/api/templates/tpl_x', {}],
    // Settings → Admin (a client may report a problem since Dec 2026: Settings → App)
    ['GET', '/api/settings'],
    ['PUT', '/api/settings', { emailToClients: true }],
    ['PUT', '/api/settings', { artVisibility: 'all-except-changes-requested' }],
    ['POST', '/api/trainers', { email: 'eve@test.example' }],
    ['POST', '/api/trainers', { email: 'jordan@test.example' }],
    ['DELETE', `/api/trainers/${x.maya.id}`, {}],
    ['PUT', `/api/trainers/${x.maya.id}`, { name: 'Hacked' }],
    ['POST', '/api/settings/test-email', {}],
    // Dev tools don't exist on this server at all.
    ['POST', '/api/dev/seed', {}],
    ['POST', '/api/dev/login', { userId: 'anything' }],
    ['GET', '/api/dev/users'],
    ['GET', '/api/dev/outbox'],
  ];

  test('every Studio route answers 403 or 404 to a client', async () => {
    for (const client of [w.maya.agent, w.jordan.agent]) {
      for (const [method, path, body] of studioCalls(w)) {
        const r = await client.call(method, path, body);
        expect([403, 404], `${method} ${path} → ${r.status} ${r.text}`).toContain(r.status);
        expect(r.text).not.toContain('Secret draft');
      }
    }
  });

  test('… and changes nothing', async () => {
    for (const [method, path, body] of studioCalls(w)) await w.jordan.agent.call(method, path, body);
    const d = await w.annie.get(`/api/workouts/${w.draft.id}`);
    expect(d.body.title).toBe(w.draft.title);
    expect(d.body.revision).toBe(w.draft.revision);
    expect((await w.annie.get('/api/workouts/w_new')).status).toBe(404);
    expect((await w.annie.get(`/api/publications/${w.cls.id}`)).body.status).toBe('live');
    expect((await w.annie.get(`/api/publications/${w.mayaPub.id}`)).body.status).toBe('live');
    const bank = (await w.annie.get('/api/exercises')).body as { id: string; name: string }[];
    expect(bank.find((e) => e.id === 'curl')!.name).toBe('Curl');
    const roster = (await w.annie.get('/api/clients')).body as { email: string }[];
    expect(roster.map((c) => c.email)).not.toContain('eve@test.example');
  });

  test('no cookie at all: 401 everywhere but sign-in', async () => {
    const anon = w.s.agent();
    for (const [method, path, body] of [...studioCalls(w).filter(([, p]) => !p.startsWith('/api/dev')), ['GET', '/api/today'], ['GET', `/api/publications/${w.cls.id}`], ['GET', '/api/me']] as [string, string, unknown?][]) {
      const r = await anon.call(method, path, body);
      expect(r.status, `${method} ${path}`).toBe(401);
    }
  });

  test('a forged or stale cookie is treated as signed out', async () => {
    const forged = w.s.agent();
    forged.cookie = 'aw_session=forged-token-value';
    expect((await forged.get('/api/today')).status).toBe(401);
    const m = w.maya.agent;
    const stolen = m.cookie;
    await m.post('/api/auth/logout');
    const replay = w.s.agent();
    replay.cookie = stolen;
    expect((await replay.get('/api/today')).status).toBe(401);
  });
});

describe('R4: client payloads carry no drafts, roster or other people’s assignments', () => {
  test('Today and publication payloads', async () => {
    const roster = (await w.annie.get('/api/clients')).body as { id: string; email: string; name: string }[];
    const maya = roster.find((c) => c.id === w.maya.id)!;
    const payloads = [
      (await w.jordan.agent.get('/api/today')).text,
      (await w.jordan.agent.get(`/api/publications/${w.cls.id}`)).text,
      (await w.jordan.agent.get('/api/me')).text,
    ];
    for (const text of payloads) {
      for (const secret of [w.draft.id, w.secretDraft.id, 'Secret draft', w.mayaPub.id, maya.id, maya.email, maya.name, 'workoutId', 'idempotencyKey', 'k-class', '"source"', 'repeatOf']) {
        expect(text, secret).not.toContain(secret);
      }
    }
  });
});

describe('R5: invites are one-use, tied to one email, and expire after 7 days', () => {
  test('a used invite cannot be used again', async () => {
    const token = (await inviteAndJoin(w.s, w.annie, 'Pat Test', 'pat@test.example')).token;
    expect((await w.s.agent().get(`/api/invites/${token}`)).status).toBe(410);
    const again = w.s.agent();
    expect((await again.post(`/api/invites/${token}/accept`, { email: 'pat@test.example' })).status).toBe(410);
  });

  test('an invite only works for its own email', async () => {
    await w.annie.post('/api/clients', { name: 'Sam Test', email: 'sam@test.example' });
    const token = inviteTokenIn(w.s.outbox.last('sam@test.example')!.text)!;
    const sent = w.s.outbox.sent.length;
    const r = await w.s.agent().post(`/api/invites/${token}/accept`, { email: 'eve@test.example' });
    expect(r.status).toBe(403);
    expect(w.s.outbox.sent.length).toBe(sent); // no code went anywhere
    // The right email still works afterwards.
    expect((await w.s.agent().post(`/api/invites/${token}/accept`, { email: 'SAM@test.example ' })).status).toBe(200);
  });

  test('an invite expires after 7 days, even mid-sign-in', async () => {
    await w.annie.post('/api/clients', { name: 'Lee Test', email: 'lee@test.example' });
    const token = inviteTokenIn(w.s.outbox.last('lee@test.example')!.text)!;
    w.s.advance(7 * DAY - 60_000);
    expect((await w.s.agent().get(`/api/invites/${token}`)).status).toBe(200);
    const late = w.s.agent();
    expect((await late.post(`/api/invites/${token}/accept`, { email: 'lee@test.example' })).status).toBe(200);
    w.s.advance(2 * 60_000); // the 7 days run out before the code is typed
    const r = await late.post('/api/auth/verify', { email: 'lee@test.example', code: codeIn(w.s.outbox.last('lee@test.example')!.text) });
    expect(r.status).toBe(410);
    expect((await late.get('/api/today')).status).toBe(401);
    expect((await w.s.agent().get(`/api/invites/${token}`)).status).toBe(410);
    expect((await w.s.agent().post(`/api/invites/${token}/accept`, { email: 'lee@test.example' })).status).toBe(410);
    const roster = (await w.annie.get('/api/clients')).body as { email: string; status: string }[];
    expect(roster.find((c) => c.email === 'lee@test.example')!.status).toBe('expired');
  });

  test('re-inviting replaces the old link', async () => {
    const created = await w.annie.post('/api/clients', { name: 'Kim Test', email: 'kim@test.example' });
    const old = inviteTokenIn(w.s.outbox.last('kim@test.example')!.text)!;
    expect((await w.annie.post('/api/invites', { clientId: created.body.id })).status).toBe(201);
    const fresh = inviteTokenIn(w.s.outbox.last('kim@test.example')!.text)!;
    expect(fresh).not.toBe(old);
    expect((await w.s.agent().get(`/api/invites/${old}`)).status).toBe(404);
    expect((await w.s.agent().get(`/api/invites/${fresh}`)).status).toBe(200);
  });

  // One code per iPhone client: the Home Screen app never sees the invite link, so an invited address
  // joins through normal sign-in. The emailed code proves the address; the invite is claimed once.
  test('someone invited joins through normal sign-in, and the invite is claimed exactly once', async () => {
    await w.annie.post('/api/clients', { name: 'Ash Test', email: 'ash@test.example' });
    const token = inviteTokenIn(w.s.outbox.last('ash@test.example')!.text)!;
    const app = w.s.agent(); // the Home Screen app: its own cookies, no invite link
    const unknown = await w.s.agent().post('/api/auth/code', { email: 'nobody@test.example' });
    const asked = await app.post('/api/auth/code', { email: 'ash@test.example' });
    expect(asked.text).toBe(unknown.text); // the same answer as anyone gets
    const code = codeIn(w.s.outbox.last('ash@test.example')!.text)!;
    expect((await app.post('/api/auth/verify', { email: 'Ash@Test.example', code })).status).toBe(200);
    expect((await app.get('/api/today')).status).toBe(200);
    const roster = (await w.annie.get('/api/clients')).body as { email: string; status: string }[];
    expect(roster.find((c) => c.email === 'ash@test.example')!.status).toBe('joined');
    // The invite link is used up now, and signing in again is the normal flow.
    expect((await w.s.agent().get(`/api/invites/${token}`)).status).toBe(410);
    expect((await w.s.agent().post(`/api/invites/${token}/accept`, { email: 'ash@test.example' })).status).toBe(410);
    expect((await (await signIn(w.s, 'ash@test.example')).get('/api/today')).status).toBe(200);
  });

  test('an expired invite gets no code through sign-in: the same answer, no email', async () => {
    await w.annie.post('/api/clients', { name: 'Ash Test', email: 'ash@test.example' });
    w.s.advance(7 * DAY + 60_000);
    const sent = w.s.outbox.sent.length;
    const r = await w.s.agent().post('/api/auth/code', { email: 'ash@test.example' });
    const unknown = await w.s.agent().post('/api/auth/code', { email: 'nobody@test.example' });
    expect([r.status, r.text]).toEqual([unknown.status, unknown.text]);
    expect(w.s.outbox.sent.length).toBe(sent);
  });

  test('an invite that runs out while the code is being typed can’t be claimed through sign-in either', async () => {
    await w.annie.post('/api/clients', { name: 'Ash Test', email: 'ash@test.example' });
    w.s.advance(7 * DAY - 60_000);
    const app = w.s.agent();
    await app.post('/api/auth/code', { email: 'ash@test.example' });
    w.s.advance(2 * 60_000);
    const r = await app.post('/api/auth/verify', { email: 'ash@test.example', code: codeIn(w.s.outbox.last('ash@test.example')!.text) });
    expect(r.status).toBe(410);
    expect((await app.get('/api/today')).status).toBe(401);
  });

  test('a used or replaced invite gives sign-in nothing to claim', async () => {
    // Used: joined through the link on a laptop; a code asked for earlier in the app no longer works.
    await w.annie.post('/api/clients', { name: 'Ash Test', email: 'ash@test.example' });
    const app = w.s.agent();
    await app.post('/api/auth/code', { email: 'ash@test.example' });
    const early = codeIn(w.s.outbox.last('ash@test.example')!.text)!;
    const token = inviteTokenIn(w.s.outbox.sent.filter((e) => e.to === 'ash@test.example').map((e) => e.text).find((t) => inviteTokenIn(t))!)!;
    const laptop = w.s.agent();
    await laptop.post(`/api/invites/${token}/accept`, { email: 'ash@test.example' });
    expect((await laptop.post('/api/auth/verify', { email: 'ash@test.example', code: codeIn(w.s.outbox.last('ash@test.example')!.text) })).status).toBe(200);
    expect((await app.post('/api/auth/verify', { email: 'ash@test.example', code: early })).status).toBe(401);
    // Replaced: Annie sent a new invite; a code carrying the old one can't claim anything.
    const kim = await w.annie.post('/api/clients', { name: 'Kim Test', email: 'kim@test.example' });
    const kimApp = w.s.agent();
    await kimApp.post('/api/auth/code', { email: 'kim@test.example' });
    const kimCode = codeIn(w.s.outbox.last('kim@test.example')!.text)!;
    await w.annie.post('/api/invites', { clientId: kim.body.id });
    expect((await kimApp.post('/api/auth/verify', { email: 'kim@test.example', code: kimCode })).status).toBe(410);
    expect((await kimApp.get('/api/today')).status).toBe(401);
  });

  test('unknown emails get the same answer and no email', async () => {
    const sent = w.s.outbox.sent.length;
    const known = await w.s.agent().post('/api/auth/code', { email: 'maya@test.example' });
    const unknown = await w.s.agent().post('/api/auth/code', { email: 'nobody@test.example' });
    expect(unknown.status).toBe(known.status);
    expect(unknown.text).toBe(known.text);
    expect(w.s.outbox.sent.length).toBe(sent + 1);
  });

  test('recovery is the same email-code flow', async () => {
    await w.maya.agent.post('/api/auth/logout');
    expect((await w.maya.agent.get('/api/today')).status).toBe(401);
    const back = await signIn(w.s, 'maya@test.example');
    expect(ids((await back.get('/api/today')).body.mine)).toEqual([w.mayaPub.id]);
  });

  test('codes expire after 10 minutes and allow 5 tries', async () => {
    const a = w.s.agent();
    await a.post('/api/auth/code', { email: 'jordan@test.example' });
    const code = codeIn(w.s.outbox.last('jordan@test.example')!.text)!;
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await a.post('/api/auth/verify', { email: 'jordan@test.example', code: wrong })).status).toBe(401);
    expect((await a.post('/api/auth/verify', { email: 'jordan@test.example', code })).status).toBe(401); // burned

    await a.post('/api/auth/code', { email: 'jordan@test.example' });
    const code2 = codeIn(w.s.outbox.last('jordan@test.example')!.text)!;
    w.s.advance(10 * 60_000 + 1);
    expect((await a.post('/api/auth/verify', { email: 'jordan@test.example', code: code2 })).status).toBe(401);
  });

  test('code requests are rate limited per email', async () => {
    w.s.advance(15 * 60_000 + 1); // a fresh window (joining used one request)
    const a = w.s.agent();
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await a.post('/api/auth/code', { email: 'jordan@test.example' })).status);
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });
});

describe('Picture reviews reach clients only as a status, for their own workouts’ moves', () => {
  test('Today and a publication carry the status (never Annie’s note), for moves in them only', async () => {
    const moves = w.cls.snapshot.sections.flatMap((s) => s.moves.map((m) => m.exerciseId));
    const bank = (await w.annie.get('/api/exercises')).body as { id: string }[];
    const inWorkout = bank.find((e) => moves.includes(e.id))!;
    const elsewhere = bank.find((e) => !moves.includes(e.id))!;
    const review = { status: 'change', note: 'Annie’s private note', at: '2026-12-04T00:00:00.000Z', v: 'abc' };
    for (const e of [inWorkout, elsewhere]) await w.annie.put(`/api/exercises/${e.id}`, { ...e, artReview: review });

    const t = await w.jordan.agent.get('/api/today');
    expect(t.body.artReviews).toEqual({ [inWorkout.id]: { status: 'change', v: 'abc' } });
    const p = await w.jordan.agent.get(`/api/publications/${w.cls.id}`);
    expect(p.body.artReviews).toEqual({ [inWorkout.id]: { status: 'change', v: 'abc' } });
    expect(JSON.stringify([t.body, p.body])).not.toContain('private note');
    // Someone else's workout still 404s, reviews and all.
    expect((await w.jordan.agent.get(`/api/publications/${w.mayaPub.id}`)).status).toBe(404);
  });
});

describe('Block-item picture reviews (Run, Farmer Carry)', () => {
  test('only Annie can read or write them; clients get the status, never the note', async () => {
    const review = { status: 'change', note: 'Run taller', at: '2026-12-04T00:00:00.000Z', v: 'abc' };
    expect((await w.jordan.agent.put('/api/art-reviews/block-run', review)).status).toBe(403);
    expect((await w.jordan.agent.get('/api/art-reviews')).status).toBe(403);
    expect((await w.annie.put('/api/art-reviews/goblet-squat', review)).status).toBe(400); // exercise pictures keep theirs on the exercise
    expect((await w.annie.put('/api/art-reviews/block-run', review)).status).toBe(200);
    expect((await w.annie.get('/api/art-reviews')).body).toEqual({ 'block-run': review });
    const t = await w.jordan.agent.get('/api/today');
    expect(t.body.artReviews['block-run']).toEqual({ status: 'change', v: 'abc' });
    expect(JSON.stringify(t.body)).not.toContain('Run taller');
    expect((await w.annie.get('/api/export')).body.artReviews).toEqual({ 'block-run': review });
  });
});

describe('R7: classes (Dec 9 2026: a 6 am and a 7 am class)', () => {
  // "Class workouts: Everyone sees every class" is the default (Luke, Dec 10 2026). Each class has its
  // people ticked here, and they're ignored: everyone sees both classes; one person's workout stays theirs.
  test('Everyone (the default): every client sees every class workout, people in no class too; personal ones stay private', async () => {
    const today = localDate(w.s.now());
    expect((await w.annie.put('/api/settings', { classes: [
      { id: 'cls_six', name: '6 am class', time: '06:00', memberIds: [w.maya.id] },
      { id: 'cls_seven', name: '7 am class', time: '07:00', memberIds: [] },
    ] })).status).toBe(200);
    expect((await w.annie.get('/api/settings')).body.settings.classWorkouts).toBe('everyone');
    const pub = async (audience: Publication['audience'], key: string) =>
      (await w.annie.post(`/api/workouts/${w.draft.id}/publish`, { audience, date: today, idempotencyKey: key })).body as Publication;
    const seven = await pub({ type: 'class', classIds: ['cls_seven'] }, 'k-7');
    const six = await pub({ type: 'class', classIds: ['cls_six'] }, 'k-6');
    for (const who of [w.maya, w.jordan]) { // Jordan is in no class
      const t = await who.agent.get('/api/today');
      expect(ids(t.body.class)).toEqual([w.cls.id, six.id, seven.id].sort());
      expect((await who.agent.get(`/api/publications/${seven.id}`)).status).toBe(200);
      expect((await who.agent.post(`/api/publications/${six.id}/started`)).status).toBe(200);
    }
    const m = (await w.maya.agent.get('/api/today')).body;
    expect(m.class.find((p: Publication) => p.id === seven.id)).toMatchObject({ classNames: ['7 am class'], classTime: '07:00' });
    expect(m.class.find((p: Publication) => p.id === six.id)).toMatchObject({ classNames: ['6 am class'], classTime: '06:00' });
    // Maya's own workout: still only hers, and the same 404 as "doesn't exist" for anyone else.
    const theirs = await w.jordan.agent.get(`/api/publications/${w.mayaPub.id}`);
    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual((await w.jordan.agent.get('/api/publications/pub_doesnotexist')).body);
    expect(ids((await w.jordan.agent.get('/api/today')).body.mine)).not.toContain(w.mayaPub.id);
  });

  test('Only their own class: a class workout shows only to members of its classes; others get the same 404; old ones go to every class', async () => {
    const six = { id: 'cls_six', name: '6 am class', time: '06:00', memberIds: [w.maya.id] };
    const seven = { id: 'cls_seven', name: '7 am class', time: '07:00', memberIds: [w.jordan.id] };
    expect((await w.annie.put('/api/settings', { classes: [six, seven], classWorkouts: 'their-classes' })).status).toBe(200);
    const today = localDate(w.s.now());
    const pub = async (audience: Publication['audience'], key: string) =>
      (await w.annie.post(`/api/workouts/${w.draft.id}/publish`, { audience, date: today, idempotencyKey: key })).body as Publication;
    const sixOnly = await pub({ type: 'class', classIds: ['cls_six'] }, 'k-six');
    const both = await pub({ type: 'class', classIds: ['cls_six', 'cls_seven'] }, 'k-both');

    const m = await w.maya.agent.get('/api/today');
    expect(ids(m.body.class)).toEqual([w.cls.id, sixOnly.id, both.id].sort()); // w.cls: sent before classes, so every class
    expect(m.body.class.find((p: Publication) => p.id === sixOnly.id).classNames).toEqual(['6 am class']);
    const j = await w.jordan.agent.get('/api/today');
    expect(ids(j.body.class)).toEqual([w.cls.id, both.id].sort());

    // Jordan (7 am) can't open the 6 am workout, even by link; it's the same answer as "doesn't exist".
    const theirs = await w.jordan.agent.get(`/api/publications/${sixOnly.id}`);
    const missing = await w.jordan.agent.get('/api/publications/pub_doesnotexist');
    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual(missing.body);
    expect((await w.jordan.agent.post(`/api/publications/${sixOnly.id}/started`)).status).toBe(404);
    expect((await w.maya.agent.get(`/api/publications/${sixOnly.id}`)).status).toBe(200);
  });

  test('Only their own class: someone in no class sees only their own workouts; someone in both sees both', async () => {
    const today = localDate(w.s.now());
    await w.annie.put('/api/settings', { classWorkouts: 'their-classes', classes: [
      { id: 'cls_six', name: '6 am class', time: '06:00', memberIds: [w.maya.id] },
      { id: 'cls_seven', name: '7 am class', time: '07:00', memberIds: [w.maya.id] },
    ] });
    const seven = (await w.annie.post(`/api/workouts/${w.draft.id}/publish`, { audience: { type: 'class', classIds: ['cls_seven'] }, date: today, idempotencyKey: 'k-7' })).body as Publication;
    const j = await w.jordan.agent.get('/api/today');
    expect(j.body.class).toEqual([]);
    expect((await w.jordan.agent.get(`/api/publications/${w.cls.id}`)).status).toBe(404);
    const m = await w.maya.agent.get('/api/today');
    expect(ids(m.body.class)).toEqual([w.cls.id, seven.id].sort());
    expect(ids(m.body.mine)).toEqual([w.mayaPub.id]);
  });

  test('a workout for a class that doesn’t exist is refused', async () => {
    await w.annie.put('/api/settings', { classes: [{ id: 'cls_six', name: '6 am class', time: null, memberIds: [] }] });
    const r = await w.annie.post(`/api/workouts/${w.draft.id}/publish`, { audience: { type: 'class', classIds: ['cls_gone'] }, date: localDate(w.s.now()), idempotencyKey: 'k-x' });
    expect(r.status).toBe(400);
    const again = await w.annie.post(`/api/publications/${w.cls.id}/republish`, { audience: { type: 'class', classIds: ['cls_gone'] }, date: localDate(w.s.now()), idempotencyKey: 'k-y' });
    expect(again.status).toBe(400);
  });
});
