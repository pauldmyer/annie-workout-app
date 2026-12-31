import { beforeEach, describe, expect, test } from 'vitest';
import { BANK } from '../shared/bank';
import { compile } from '../shared/compile';
import { localDate } from '../shared/dates';
import { CIRCUITS } from '../shared/templates';
import { draftFrom, templateFrom } from '../shared/builder-tools';
import type { Publication, Workout } from '../shared/types';
import { createApp } from './app';
import { keys, PREFIX } from './db/keys';
import { inviteAndJoin, makeServer, signIn, TRAINER_EMAIL, type Agent, type Server } from './test-kit';

let s: Server;
let annie: Agent;
let draft: Workout;
const today = () => localDate(s.now());

beforeEach(async () => {
  s = makeServer();
  annie = await signIn(s, TRAINER_EMAIL);
  draft = (await annie.put(`/api/workouts/${CIRCUITS[0]!.key}-1`, { ...CIRCUITS[0]!.build(), id: `${CIRCUITS[0]!.key}-1` })).body;
});

const publish = (key: string, extra: object = {}) =>
  annie.post<Publication>(`/api/workouts/${draft.id}/publish`, { audience: { type: 'class' }, date: today(), idempotencyKey: key, ...extra });

describe('drafts: revision compare-and-set (S11)', () => {
  test('each save moves the revision on by one', async () => {
    expect(draft.revision).toBe(1);
    const next = await annie.put(`/api/workouts/${draft.id}`, { ...draft, title: 'Renamed' });
    expect(next.status).toBe(200);
    expect(next.body.revision).toBe(2);
    expect(next.body.title).toBe('Renamed');
  });

  test('a save from a stale revision is refused with the current draft', async () => {
    await annie.put(`/api/workouts/${draft.id}`, { ...draft, title: 'From the phone' });
    const r = await annie.put(`/api/workouts/${draft.id}`, { ...draft, title: 'From the laptop' });
    expect(r.status).toBe(409);
    expect(r.body.current.title).toBe('From the phone');
    expect(r.body.current.revision).toBe(2);
  });

  test('two saves from the same base at the same moment: exactly one wins', async () => {
    const results = await Promise.all(['A', 'B', 'C'].map((t) => annie.put(`/api/workouts/${draft.id}`, { ...draft, title: t })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const stored = (await annie.get(`/api/workouts/${draft.id}`)).body;
    expect(stored.title).toBe(results.find((r) => r.status === 200)!.body.title);
  });

  test('publishedVersion and dirty come from the server, not the client', async () => {
    const r = await annie.put(`/api/workouts/${draft.id}`, { ...draft, publishedVersion: 99, dirty: false });
    expect(r.body.publishedVersion).toBe(0);
    expect(r.body.dirty).toBe(true);
  });

  test('bad drafts are rejected', async () => {
    expect((await annie.put(`/api/workouts/${draft.id}`, { ...draft, work: -1 })).status).toBe(400);
    expect((await annie.put(`/api/workouts/${draft.id}`, { ...draft, id: 'other' })).status).toBe(400);
    expect((await annie.put(`/api/workouts/${draft.id}`, 'nope')).status).toBe(400);
  });
});

describe('publishing (S9, S10)', () => {
  test('the same idempotency key publishes once, even when sent twice at once', async () => {
    const [a, b] = await Promise.all([publish('double-tap'), publish('double-tap')]);
    expect(a.body.id).toBe(b.body.id);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    const again = await publish('double-tap');
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(a.body.id);
    expect((await annie.get<Publication[]>('/api/publications')).body.filter((p) => p.workoutId === draft.id)).toHaveLength(1);
  });

  test('the server compiles the stored draft; the snapshot matches compile()', async () => {
    const p = (await publish('k1')).body;
    const byId = new Map(BANK.map((e) => [e.id, e]));
    expect(p.snapshot.steps).toEqual(JSON.parse(JSON.stringify(compile(draft, byId))));
    expect(p.snapshot.totalSeconds).toBe(38 * 60 + 30);
    expect(p.version).toBe(1);
  });

  test('editing after publishing makes a new version; the old snapshot never changes', async () => {
    const v1 = (await publish('k1')).body;
    const raw = await s.redis.get(keys.publication(v1.id));
    const edited = (await annie.put(`/api/workouts/${draft.id}`, { ...draft, revision: 1, title: 'Edited title' })).body;
    expect(edited.dirty).toBe(true);
    expect(edited.publishedVersion).toBe(1);
    const v2 = (await annie.post<Publication>(`/api/workouts/${draft.id}/publish`, { audience: { type: 'class' }, date: today(), idempotencyKey: 'k2' })).body;
    expect(v2.version).toBe(2);
    expect(v2.snapshot.title).toBe('Edited title');
    const old = (await annie.get<Publication>(`/api/publications/${v1.id}`)).body;
    expect(old.snapshot.title).toBe('Back, Biceps & Legs');
    expect(await s.redis.get(keys.publication(v1.id))).toBe(raw);
    expect((await annie.get(`/api/workouts/${draft.id}`)).body.dirty).toBe(false);
  });

  test('unpublish changes the status only', async () => {
    const p = (await publish('k1')).body;
    const raw = await s.redis.get(keys.publication(p.id));
    expect((await annie.post(`/api/publications/${p.id}/unpublish`)).status).toBe(200);
    expect(await s.redis.get(keys.publication(p.id))).toBe(raw);
    const after = (await annie.get<Publication>(`/api/publications/${p.id}`)).body;
    expect(after.status).toBe('unpublished');
    expect(after.snapshot).toEqual(p.snapshot);
  });

  test('a move that isn’t in the bank (an "Open in app" link named one) is never sent', async () => {
    const withMissing = structuredClone(draft);
    withMissing.sections[0]!.moves[1] = { id: 'mv_x', exerciseId: '_missing', missing: 'Wall Ball Toss' };
    const saved = (await annie.put<Workout>(`/api/workouts/${draft.id}`, withMissing)).body;
    expect(saved.sections[0]!.moves[1]!.missing).toBe('Wall Ball Toss');
    const r = await publish('k-missing');
    expect(r.status).toBe(400);
    expect((r.body as unknown as { error: string }).error).toMatch(/Wall Ball Toss/);
    expect((await annie.get<Publication[]>('/api/publications')).body.filter((p) => p.workoutId === draft.id)).toHaveLength(0);
  });

  test('an "or" move: sent with both choices in the snapshot; an "or" choice that isn\'t in the bank is refused', async () => {
    const ok = structuredClone(draft);
    ok.sections[0]!.moves[0] = { ...ok.sections[0]!.moves[0]!, or: 'goblet-squat' };
    await annie.put<Workout>(`/api/workouts/${draft.id}`, ok);
    const r = await publish('k-or');
    expect(r.status).toBe(201);
    const m = (r.body as unknown as Publication).snapshot.sections[0]!.moves[0]!;
    expect(m.name).toMatch(/ or Goblet Squat$/);
    expect(m.or?.exerciseId).toBe('goblet-squat');
    expect((r.body as unknown as Publication).snapshot.steps.find((st) => st.orExerciseId)?.orExerciseId).toBe('goblet-squat');
    const bad = structuredClone(ok);
    bad.sections[0]!.moves[0]!.or = 'no-such-move';
    await annie.put<Workout>(`/api/workouts/${draft.id}`, { ...bad, revision: (await annie.get<Workout>(`/api/workouts/${draft.id}`)).body.revision });
    const refused = await publish('k-or-bad', { revision: (await annie.get<Workout>(`/api/workouts/${draft.id}`)).body.revision });
    expect(refused.status).toBe(400);
    expect((refused.body as unknown as { error: string }).error).toMatch(/“or” choice/);
  });

  test('a stale preview is refused', async () => {
    const r = await publish('k1', { revision: 0 });
    expect(r.status).toBe(409);
    expect((await publish('k2', { revision: 1 })).status).toBe(201);
  });

  test('one-person publishing needs someone on the roster; empty workouts are refused', async () => {
    expect((await publish('k1', { audience: { type: 'person', clientId: 'u_nobody' } })).status).toBe(400);
    const annieId = (await annie.get('/api/me')).body.id;
    expect((await publish('k2', { audience: { type: 'person', clientId: annieId } })).status).toBe(400);
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    expect((await publish('k3', { audience: { type: 'person', clientId: maya.id } })).status).toBe(201);

    const empty = (await annie.put('/api/workouts/w_empty', { ...CIRCUITS[0]!.build(), id: 'w_empty', sections: [] })).body;
    expect((await annie.post(`/api/workouts/${empty.id}/publish`, { audience: { type: 'class' }, date: today(), idempotencyKey: 'k4' })).status).toBe(400);
  });

  test('a one-person workout sits beside the class workout, never instead of it', async () => {
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const cls = (await publish('k-class')).body;
    const mine = (await publish('k-maya', { audience: { type: 'person', clientId: maya.id } })).body;
    const t = (await maya.agent.get('/api/today')).body;
    expect(t.class.map((p: Publication) => p.id)).toEqual([cls.id]);
    expect(t.mine.map((p: Publication) => p.id)).toEqual([mine.id]);
  });
});

describe('Today window (open decision #13, configurable)', () => {
  test('upcoming classes, the 2 most recent past classes, and nothing older', async () => {
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const days = [-9, -8, -7, -6, -5, -4, -3, 0, 2];
    for (const d of days) {
      const date = localDate(new Date(s.now().getTime() + d * 86400000));
      await annie.post(`/api/workouts/${draft.id}/publish`, { audience: { type: 'class' }, date, idempotencyKey: `day${d}` });
    }
    const t = (await maya.agent.get('/api/today')).body;
    expect(t.class.map((p: Publication) => p.date)).toEqual([-4, -3, 0, 2].map((d) => localDate(new Date(s.now().getTime() + d * 86400000))));
  });
});

describe('auth details', () => {
  test('the session cookie is HttpOnly, SameSite=Lax and lasts ~180 days', async () => {
    const a = s.agent();
    await a.post('/api/auth/code', { email: TRAINER_EMAIL });
    const code = /\b(\d{6})\b/.exec(s.outbox.last(TRAINER_EMAIL)!.text)![1];
    const r = await a.post('/api/auth/verify', { email: TRAINER_EMAIL, code });
    const cookie = r.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=15552000/);
    expect(cookie).not.toContain(code!);
  });

  test('signed-in answers are never stored by the browser (no-store), even errors', async () => {
    for (const path of ['/api/me', '/api/workouts', '/api/publications', '/api/today', '/api/publications/nope']) {
      expect((await annie.call('GET', path)).headers.get('cache-control'), path).toBe('no-store');
    }
    expect((await s.agent().call('GET', '/api/me')).headers.get('cache-control')).toBe('no-store'); // 401
  });

  test('changes must be JSON (blocks cross-site form posts)', async () => {
    const r = await annie.call('POST', `/api/publications/whatever/unpublish`, undefined, { 'content-type': 'application/x-www-form-urlencoded' });
    expect(r.status).toBe(415);
  });

  test('no secrets are stored in the clear', async () => {
    const a = s.agent();
    await a.post('/api/auth/code', { email: TRAINER_EMAIL });
    const code = /\b(\d{6})\b/.exec(s.outbox.last(TRAINER_EMAIL)!.text)![1]!;
    const token = a.cookie.split('=')[1] ?? annie.cookie.split('=')[1]!;
    const all = (await Promise.all(s.redis.keys().map(async (k) => k + ' ' + (await s.redis.get(k).catch(() => ''))))).join('\n');
    expect(all).not.toContain(code);
    expect(all).not.toContain(token);
  });
});

describe('storage', () => {
  test('every key comes from keys.ts and starts with aw:v1:', async () => {
    await publish('k1');
    await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const all = s.redis.keys();
    expect(all.length).toBeGreaterThan(60);
    for (const k of all) expect(k.startsWith(PREFIX), k).toBe(true);
  });

  test('a corrupted document fails loudly instead of reaching a screen', async () => {
    await s.redis.set(keys.workout(draft.id), JSON.stringify({ ...draft, sections: 'oops' }));
    expect((await annie.get(`/api/workouts/${draft.id}`)).status).toBe(500);
  });
});

describe('export', () => {
  test('one JSON file with the bank, drafts, publications and roster, and nothing that signs anyone in', async () => {
    await publish('k1');
    await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const r = await annie.get('/api/export');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toMatch(/attachment; filename="annie-workouts-\d{4}-\d{2}-\d{2}\.json"/);
    expect(r.body.exercises).toHaveLength(BANK.length);
    expect(r.body.workouts.map((w: Workout) => w.id)).toEqual([draft.id]);
    expect(r.body.publications).toHaveLength(1);
    expect(r.body.clients.map((c: { email: string }) => c.email)).toEqual(['maya@test.example']);
    expect(r.text).not.toMatch(/inviteHash|session|"hash"/);
  });
});

describe('my templates (Save as my template)', () => {
  test('save, list, rename (keeps when it was made), delete, and put back (Undo)', async () => {
    const t = templateFrom(draft, 'Back day', s.now());
    const saved = await annie.put(`/api/templates/${t.id}`, t);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(t);
    expect((await annie.get('/api/templates')).body).toEqual([t]);

    s.advance(60_000);
    const renamed = await annie.put(`/api/templates/${t.id}`, { ...t, name: 'Back & biceps', createdAt: '2020-01-01T00:00:00.000Z' });
    expect(renamed.body.name).toBe('Back & biceps');
    expect(renamed.body.createdAt).toBe(t.createdAt);
    expect(renamed.body.updatedAt).toBe(s.now().toISOString());

    expect((await annie.call('DELETE', `/api/templates/${t.id}`)).status).toBe(200);
    expect((await annie.get('/api/templates')).body).toEqual([]);
    expect((await annie.put(`/api/templates/${t.id}`, renamed.body)).status).toBe(200);
    expect((await annie.get('/api/templates')).body.map((x: { name: string }) => x.name)).toEqual(['Back & biceps']);
  });

  test('the oldest first; a bad one is refused', async () => {
    const a = templateFrom(draft, 'A', s.now());
    s.advance(1000);
    const b = templateFrom(draft, 'B', s.now());
    await annie.put(`/api/templates/${b.id}`, b);
    await annie.put(`/api/templates/${a.id}`, a);
    expect((await annie.get('/api/templates')).body.map((x: { name: string }) => x.name)).toEqual(['A', 'B']);
    expect((await annie.put(`/api/templates/${a.id}`, { ...a, name: '  ' })).status).toBe(400);
    expect((await annie.put(`/api/templates/${a.id}`, { ...a, workout: { ...a.workout, sections: [] } })).status).toBe(400);
    expect((await annie.put('/api/templates/other', a)).status).toBe(400);
  });

  test('a draft made from one is its own workout: deleting the template leaves it, and what was sent', async () => {
    const t = templateFrom(draft, 'Back day', s.now());
    await annie.put(`/api/templates/${t.id}`, t);
    const d = draftFrom(t, s.now());
    const made = await annie.put(`/api/workouts/${d.id}`, d);
    expect(made.status).toBe(200);
    const sent = await annie.post<Publication>(`/api/workouts/${d.id}/publish`, { audience: { type: 'class' }, date: today(), idempotencyKey: 'from-tpl', revision: made.body.revision });
    expect(sent.status).toBe(201);
    await annie.put(`/api/templates/${t.id}`, { ...t, name: 'Renamed', workout: { ...t.workout, sections: t.workout.sections.slice(0, 1) } });
    await annie.call('DELETE', `/api/templates/${t.id}`);
    expect((await annie.get(`/api/workouts/${d.id}`)).body.sections).toHaveLength(4);
    expect((await annie.get(`/api/publications/${sent.body.id}`)).body.snapshot.sections).toHaveLength(4);
  });

  test('in the backup', async () => {
    const t = templateFrom(draft, 'Back day', s.now());
    await annie.put(`/api/templates/${t.id}`, t);
    expect((await annie.get('/api/export')).body.templates).toEqual([t]);
  });
});

describe('favorite moves', () => {
  test('kept with the move on the server (every device), never in what clients get', async () => {
    const bank = (await annie.get('/api/exercises')).body as { id: string; favorite?: boolean }[];
    const curl = bank.find((e) => e.id === 'curl')!;
    expect(curl.favorite).toBeUndefined();
    expect((await annie.put('/api/exercises/curl', { ...curl, favorite: true })).status).toBe(200);
    const other = await signIn(s, TRAINER_EMAIL); // another device
    expect(((await other.get('/api/exercises')).body as { id: string; favorite?: boolean }[]).find((e) => e.id === 'curl')!.favorite).toBe(true);
    expect((await annie.get('/api/export')).body.exercises.find((e: { id: string }) => e.id === 'curl').favorite).toBe(true);

    const withCurl = await annie.put(`/api/workouts/${draft.id}`, { ...draft, sections: [{ ...draft.sections[0]!, moves: [{ id: 'm1', exerciseId: 'curl' }] }] });
    const p = await annie.post<Publication>(`/api/workouts/${draft.id}/publish`, { audience: { type: 'class' }, date: today(), idempotencyKey: 'fav', revision: withCurl.body.revision });
    expect(JSON.stringify(p.body.snapshot)).not.toContain('favorite');
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const t = await maya.agent.get(`/api/today?date=${today()}`);
    expect(t.status).toBe(200);
    expect(t.text).not.toContain('favorite');
  });
});

describe('the bank', () => {
  test('is seeded once from Annie’s materials and keeps her edits', async () => {
    const bank = (await annie.get('/api/exercises')).body;
    expect(bank).toHaveLength(BANK.length);
    const curl = bank.find((e: { id: string }) => e.id === 'curl');
    expect((await annie.put('/api/exercises/curl', { ...curl, cue: 'Annie’s new cue' })).status).toBe(200);
    // A new process (cold start) must not re-seed over her edit.
    const { createApp } = await import('./app');
    const again = createApp({ redis: s.redis, email: s.outbox, now: s.now, config: s.config });
    const res = await again.request('/api/exercises', { headers: { cookie: annie.cookie } });
    expect(((await res.json()) as { id: string; cue: string }[]).find((e) => e.id === 'curl')!.cue).toBe('Annie’s new cue');
  });
});

describe('health and problem reports', () => {
  test('/api/health answers without signing in and reveals no data', async () => {
    const r = await s.agent().get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, version: 'dev' });
    // lastBackup: only the day of the last automatic backup (null before the first), nothing about its contents.
    expect(Object.keys(r.body).sort()).toEqual(['lastBackup', 'ok', 'store', 'time', 'version']);
    expect(r.body.lastBackup).toBeNull();
  });

  test('/api/health says 503 when the store is down', async () => {
    const { createApp } = await import('./app');
    const broken = { ...s.redis, set: async () => { throw new Error('down'); }, get: async () => { throw new Error('down'); } };
    const app = createApp({ redis: broken as never, email: s.outbox, now: s.now, config: s.config, storeName: 'upstash' });
    const res = await app.request('/api/health');
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, store: 'upstash' });
  });

  test('a problem report records the time, screen and workout', async () => {
    const r = await annie.post('/api/problems', { note: 'The total looks wrong', screen: `#/studio/w/${draft.id}`, workoutId: draft.id });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ at: s.now().toISOString(), screen: `#/studio/w/${draft.id}`, workoutId: draft.id, by: 'Annie' });
  });
});

describe('Past workouts', () => {
  test('"Publish again" repeats the same frozen workout for a new audience and day, once per key', async () => {
    const first = (await publish('k1')).body;
    await annie.put(`/api/workouts/${draft.id}`, { ...draft, title: 'Edited since' }); // must not leak into the repeat
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const body = { audience: { type: 'person', clientId: maya.id }, date: '2026-12-12', idempotencyKey: 'again-1' };
    const [a, b] = await Promise.all([annie.post(`/api/publications/${first.id}/republish`, body), annie.post(`/api/publications/${first.id}/republish`, body)]);
    expect(a.body.id).toBe(b.body.id);
    expect(a.body.id).not.toBe(first.id);
    expect(a.body.snapshot).toEqual(first.snapshot);
    expect(a.body.snapshot.title).toBe('Back, Biceps & Legs');
    expect(a.body).toMatchObject({ version: first.version, date: '2026-12-12', repeatOf: first.id, audience: { type: 'person', clientId: maya.id } });
    expect((await maya.agent.get('/api/today')).body.mine.map((p: Publication) => p.id)).toEqual([a.body.id]);
  });

  test('clients never receive the source workout', async () => {
    const p = (await publish('k1')).body;
    expect(p.source?.id).toBe(draft.id); // the trainer gets it, for "Edit a copy"
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    const r = await maya.agent.get(`/api/publications/${p.id}`);
    expect(r.text).not.toContain('"source"');
    expect(r.text).not.toContain(draft.id);
  });

  test('Annie’s five card workouts are seeded once as past class workouts, two with approximate dates', async () => {
    const seeded = makeServer({ seedPastCards: true });
    const a = await signIn(seeded, TRAINER_EMAIL);
    const pubs = (await a.get<Publication[]>('/api/publications')).body;
    expect(pubs.map((p) => [p.date, p.snapshot.title, p.dateNote ?? ''])).toEqual([
      ['2026-10-02', 'Back, Biceps & Legs', ''],
      ['2026-10-15', 'Chest, Shoulders & Legs', 'mid-October 2026'],
      ['2026-11-02', 'Lower Back, Triceps & Glutes', 'early November 2026'],
      ['2026-11-15', 'Upper Back, Shoulders & Legs', ''],
      ['2026-11-30', 'Upper Back, Biceps & Quads 3×3', ''],
    ]);
    expect(pubs.every((p) => p.audience.type === 'class' && p.source)).toBe(true);
    expect(pubs[0]!.snapshot.totalSeconds).toBe(38 * 60 + 30); // as printed
    const again = createAppAgain(seeded);
    const res = await again.request('/api/publications', { headers: { cookie: a.cookie } });
    expect(((await res.json()) as unknown[]).length).toBe(5); // not seeded twice
  });
});

function createAppAgain(x: Server) {
  return createApp({ redis: x.redis, email: x.outbox, now: x.now, config: x.config });
}

describe('shipping an imported bank', () => {
  test('adds new moves and fills empty fields, never overwriting Annie’s edits', async () => {
    const { ensureBank } = await import('./seed');
    const { Repo } = await import('./db/repo');
    const repo = new Repo(s.redis);
    // Annie edits a cue in the app.
    const curl = (await annie.get('/api/exercises')).body.find((e: { id: string }) => e.id === 'curl');
    await annie.put('/api/exercises/curl', { ...curl, cue: 'Annie’s own cue' });
    // A later deploy ships an import: a demo link for Narrow Squat (empty today), a different Curl cue, a new move.
    const shipped = BANK.map((e) => (e.id === 'narrow-squat' ? { ...e, demoUrl: 'https://youtu.be/narrow' } : e.id === 'curl' ? { ...e, cue: 'Imported cue' } : e));
    shipped.push({ id: 'imported-move', name: 'Imported Move', aliases: [], groups: ['Core'], focus: 'Core', equipment: ['Mat'], cue: '', source: "Annie's exercise notes (test.md)" });
    await ensureBank(repo, shipped);
    const after = (await annie.get('/api/exercises')).body as { id: string; cue: string; demoUrl?: string }[];
    expect(after.find((e) => e.id === 'narrow-squat')!.demoUrl).toBe('https://youtu.be/narrow');
    expect(after.find((e) => e.id === 'curl')!.cue).toBe('Annie’s own cue');
    expect(after.some((e) => e.id === 'imported-move')).toBe(true);
    expect(after).toHaveLength(BANK.length + 1);
  });
});

describe('shortened cues (Luke, Dec 15 2026)', () => {
  test('a stored cue still holding the old long text gets the short one; an edited cue stays', async () => {
    const { ensureBank, REPLACED_CUES } = await import('./seed');
    const { Repo } = await import('./db/repo');
    const repo = new Repo(s.redis);
    const all = (await annie.get('/api/exercises')).body as { id: string; cue: string }[];
    // What production holds today: the old long text, and one Annie (or Paul) has rewritten.
    await annie.put('/api/exercises/walk-outs', { ...all.find((e) => e.id === 'walk-outs'), cue: REPLACED_CUES['walk-outs'] });
    await annie.put('/api/exercises/bike', { ...all.find((e) => e.id === 'bike'), cue: 'Annie’s own bike cue' });
    await ensureBank(repo, [...BANK, { id: 'force-new-version', name: 'X', aliases: [], groups: ['Core'], focus: 'Core', equipment: [], cue: '', source: 'test' }]);
    const after = (await annie.get('/api/exercises')).body as { id: string; cue: string }[];
    expect(after.find((e) => e.id === 'walk-outs')!.cue).toBe(BANK.find((e) => e.id === 'walk-outs')!.cue);
    expect(after.find((e) => e.id === 'walk-outs')!.cue.length).toBeLessThanOrEqual(60);
    expect(after.find((e) => e.id === 'bike')!.cue).toBe('Annie’s own bike cue');
  });

  test('every replaced cue is longer than its new one, and no bank cue is over 75 characters (moves Annie wrote in the app keep her words)', async () => {
    const { REPLACED_CUES } = await import('./seed');
    for (const [id, was] of Object.entries(REPLACED_CUES)) {
      const now = BANK.find((e) => e.id === id)!.cue;
      expect(now.length).toBeLessThan(was.length);
    }
    expect(BANK.filter((e) => !e.custom && (e.cue ?? '').length > 75).map((e) => e.id)).toEqual([]);
  });
});

describe('dev seed (npm run dev and Playwright only)', () => {
  test('seeds "today" on the day the test pins, not the real clock', async () => {
    const srv = makeServer({ devTools: true });
    const a = srv.agent();
    expect((await a.call('POST', '/api/dev/seed', { today: '2026-12-10' })).status).toBe(200);
    expect((await a.call('POST', '/api/dev/login', { userId: 'c_maya' })).status).toBe(200);
    const pinned = await a.call('GET', '/api/today?date=2026-12-10');
    expect(pinned.body.class.map((p: Publication) => p.date)).toContain('2026-12-10');
    expect(pinned.body.mine.map((p: Publication) => p.date)).toEqual(['2026-12-10']);
    // Without a day, the server's own clock (Dec 7 in these tests).
    await a.call('POST', '/api/dev/seed', {});
    await a.call('POST', '/api/dev/login', { userId: 'c_maya' });
    expect((await a.call('GET', '/api/today?date=2026-12-07')).body.mine.map((p: Publication) => p.date)).toEqual([localDate(srv.now())]);
    expect((await a.call('POST', '/api/dev/seed', { today: 'Thursday' })).status).toBe(400);
  });
});
