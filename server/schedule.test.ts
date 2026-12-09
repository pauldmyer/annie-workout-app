import { beforeEach, describe, expect, test } from 'vitest';
import { addDays, localDate } from '../shared/dates';
import { weekStart } from '../shared/calendar';
import { CIRCUITS } from '../shared/templates';
import type { Publication, Workout } from '../shared/types';
import { keys } from './db/keys';
import { inviteAndJoin, makeServer, signIn, TRAINER_EMAIL, type Agent, type Server } from './test-kit';

// Schedule (Studio): move, copy ("publish again"), who has started a workout, and what clients see ahead.

let s: Server;
let annie: Agent;
let maya: { agent: Agent; id: string };
let jordan: { agent: Agent; id: string };
let draft: Workout;
const today = () => localDate(s.now());
const pub = async (key: string, audience: object, date: string) =>
  (await annie.post<Publication>(`/api/workouts/${draft.id}/publish`, { audience, date, idempotencyKey: key })).body;
const move = (a: Agent, id: string, date: string, key = `mv-${Math.random().toString(36).slice(2)}`) =>
  a.post(`/api/publications/${id}/move`, { date, today: today(), idempotencyKey: key });

beforeEach(async () => {
  s = makeServer();
  annie = await signIn(s, TRAINER_EMAIL);
  maya = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
  jordan = await inviteAndJoin(s, annie, 'Jordan', 'jordan@test.example');
  draft = (await annie.put(`/api/workouts/w_sched`, { ...CIRCUITS[0]!.build(), id: 'w_sched' })).body;
});

describe('move to another day', () => {
  test('the same publication and snapshot on the new day; clients see it there; no email', async () => {
    const p = await pub('cls-1', { type: 'class' }, today());
    const before = s.outbox.sent.length;
    const r = await move(annie, p.id, addDays(today(), 2));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: p.id, date: addDays(today(), 2), movedFrom: today(), version: p.version, status: 'live' });
    expect(r.body.snapshot).toEqual(p.snapshot);
    expect(s.outbox.sent.length).toBe(before);

    // Everywhere the day is read: the Studio list, the publication itself, the client's Today.
    const list = (await annie.get<Publication[]>('/api/publications')).body.filter((x) => x.id === p.id);
    expect(list.map((x) => x.date)).toEqual([addDays(today(), 2)]);
    const seen = await maya.agent.get(`/api/publications/${p.id}`);
    expect(seen.body.date).toBe(addDays(today(), 2));
    expect(seen.body.snapshot).toEqual(p.snapshot);
    const t = (await maya.agent.get(`/api/today?date=${today()}`)).body;
    expect(t.class.filter((x: Publication) => x.id === p.id).map((x: Publication) => x.date)).toEqual([addDays(today(), 2)]);
    // The index moved too: nothing left on the old day.
    expect((await s.redis.smembers(keys.classPublications())).filter((m) => m.endsWith(p.id))).toEqual([`${addDays(today(), 2)}|${p.id}`]);
  });

  test('a running session’s snapshot never changes: the stored document is untouched', async () => {
    const p = await pub('cls-2', { type: 'class' }, today());
    const stored = await s.redis.get(keys.publication(p.id));
    const running = (await maya.agent.get(`/api/publications/${p.id}`)).body; // what a timer loaded
    await move(annie, p.id, addDays(today(), 1));
    await move(annie, p.id, addDays(today(), 3));
    expect(await s.redis.get(keys.publication(p.id))).toBe(stored);
    const after = (await maya.agent.get(`/api/publications/${p.id}`)).body;
    expect(after.snapshot).toEqual(running.snapshot);
    expect(after.movedFrom).toBe(today()); // still the day it was first published for
  });

  test('idempotent: a retried request doesn’t move it again (so it can’t undo an Undo)', async () => {
    const p = await pub('cls-3', { type: 'class' }, today());
    expect((await move(annie, p.id, addDays(today(), 2), 'k1')).body.date).toBe(addDays(today(), 2));
    expect((await move(annie, p.id, today(), 'k2')).body.date).toBe(today()); // Undo
    const retry = await move(annie, p.id, addDays(today(), 2), 'k1'); // the first request, replayed
    expect(retry.status).toBe(200);
    expect(retry.body.date).toBe(today());
    expect((await move(annie, p.id, today(), 'k3')).body.date).toBe(today()); // same day: nothing changes
    // A key used for one workout can't move another.
    const other = await pub('cls-4', { type: 'class' }, today());
    expect((await move(annie, other.id, addDays(today(), 1), 'k1')).status).toBe(409);
  });

  test('never into the past, never an unpublished workout', async () => {
    const p = await pub('cls-5', { type: 'class' }, today());
    expect((await move(annie, p.id, addDays(today(), -3))).status).toBe(400);
    await annie.post(`/api/publications/${p.id}/unpublish`);
    expect((await move(annie, p.id, addDays(today(), 1))).status).toBe(409);
  });

  test('a client can’t move anything; “not yours” and “doesn’t exist” look the same', async () => {
    const cls = await pub('cls-6', { type: 'class' }, today());
    const mayas = await pub('maya-1', { type: 'person', clientId: maya.id }, today());
    const answers = await Promise.all([cls.id, mayas.id, 'pub_does_not_exist'].map((id) => move(jordan.agent, id, addDays(today(), 1))));
    expect(answers.map((r) => r.status)).toEqual([403, 403, 403]);
    expect(new Set(answers.map((r) => r.text)).size).toBe(1);
    expect((await move(maya.agent, mayas.id, addDays(today(), 1))).status).toBe(403);
    expect((await annie.get<Publication[]>('/api/publications')).body.find((x) => x.id === mayas.id)!.date).toBe(today());
    // For a trainer, a missing one is the plain 404.
    const missing = await move(annie, 'pub_does_not_exist', addDays(today(), 1));
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: 'Not found' });
  });

  test('a moved personal workout stays only theirs', async () => {
    const mayas = await pub('maya-2', { type: 'person', clientId: maya.id }, today());
    await move(annie, mayas.id, addDays(today(), 1));
    expect((await maya.agent.get(`/api/publications/${mayas.id}`)).body.date).toBe(addDays(today(), 1));
    const j = await jordan.agent.get(`/api/publications/${mayas.id}`);
    const none = await jordan.agent.get('/api/publications/pub_does_not_exist');
    expect([j.status, j.text]).toEqual([none.status, none.text]);
  });
});

describe('copy to another day (publish again) stays idempotent and trainer-only', () => {
  test('one copy per key; clients refused', async () => {
    const p = await pub('cls-7', { type: 'class' }, today());
    const body = { audience: { type: 'class' }, date: addDays(today(), 4), idempotencyKey: 'copy-1' };
    const [a, b] = await Promise.all([annie.post(`/api/publications/${p.id}/republish`, body), annie.post(`/api/publications/${p.id}/republish`, body)]);
    expect(a.body.id).toBe(b.body.id);
    expect(a.body.snapshot).toEqual(p.snapshot);
    expect((await maya.agent.post(`/api/publications/${p.id}/republish`, { ...body, idempotencyKey: 'copy-2' })).status).toBe(403);
  });
});

describe('who has started it (before unpublishing)', () => {
  test('counted once per person; only people who can see it; trainers read the count', async () => {
    const p = await pub('cls-8', { type: 'class' }, today());
    const mayas = await pub('maya-3', { type: 'person', clientId: maya.id }, today());
    const count = async (id: string) => (await annie.get<(Publication & { runs: number })[]>('/api/publications')).body.find((x) => x.id === id)!.runs;
    expect(await count(p.id)).toBe(0);
    await maya.agent.post(`/api/publications/${p.id}/started`);
    await maya.agent.post(`/api/publications/${p.id}/started`);
    await jordan.agent.post(`/api/publications/${p.id}/started`);
    expect(await count(p.id)).toBe(2);
    // Jordan can't mark Maya's workout (the same 404 as a missing one).
    const j = await jordan.agent.post(`/api/publications/${mayas.id}/started`);
    const none = await jordan.agent.post('/api/publications/pub_nope/started');
    expect([j.status, j.text]).toEqual([none.status, none.text]);
    expect(await count(mayas.id)).toBe(0);
  });
});

describe('clients and upcoming workouts (Settings → Admin)', () => {
  const sunday = () => weekStart(today());
  test('this week (default): only their own, this week; off: no "This week", and only the next class day ahead', async () => {
    // Mon Dec 7 2026 (T0): later this week Wed and Fri; next week Mon.
    expect(today()).toBe('2026-12-07');
    const wed = await pub('wed', { type: 'class' }, '2026-12-09');
    const fri = await pub('fri', { type: 'class' }, '2026-12-11');
    const nextMon = await pub('nmon', { type: 'class' }, '2026-12-14');
    const mayaThu = await pub('mthu', { type: 'person', clientId: maya.id }, '2026-12-10');
    const jordanThu = await pub('jthu', { type: 'person', clientId: jordan.id }, '2026-12-10');
    expect(sunday()).toBe('2026-12-06');

    // This week is the default (Luke, Dec 9 2026); Off first, as Annie can choose it.
    expect((await maya.agent.put('/api/settings', { clientsSeeUpcoming: 'off' })).status).toBe(403);
    await annie.put('/api/settings', { clientsSeeUpcoming: 'off' });
    const off = (await maya.agent.get(`/api/today?date=${today()}`)).body;
    expect(off.thisWeek).toBeUndefined();
    expect(off.class.map((p: Publication) => p.id)).toEqual([wed.id]); // "Next class · Wed", as before
    expect(off.mine.map((p: Publication) => p.id)).toEqual([mayaThu.id]);

    await annie.put('/api/settings', { clientsSeeUpcoming: 'this-week' });
    const on = (await maya.agent.get(`/api/today?date=${today()}`)).body;
    expect(on.thisWeek).toEqual([wed.id, mayaThu.id, fri.id]);
    expect(on.class.map((p: Publication) => p.id)).toEqual([wed.id, fri.id]); // not next week's
    expect(JSON.stringify(on)).not.toContain(jordanThu.id);
    expect(JSON.stringify(on)).not.toContain(nextMon.id);
    const j = (await jordan.agent.get(`/api/today?date=${today()}`)).body;
    expect(j.thisWeek).toEqual([wed.id, jordanThu.id, fri.id]);
  });
});
