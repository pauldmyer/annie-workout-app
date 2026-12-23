import { describe, expect, test } from 'vitest';
import { localDate } from '../shared/dates';
import { CIRCUITS } from '../shared/templates';
import type { Publication, Workout } from '../shared/types';
import { inviteAndJoin, makeServer, signIn, TRAINER_EMAIL } from './test-kit';

// Join live class (shared/live.ts): the class TV sends its presses; phones that can read the workout
// get the feed's id and read the presses. Same visibility rule (and the same 404) as reading the workout.

async function world() {
  const s = makeServer();
  const annie = await signIn(s, TRAINER_EMAIL);
  const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
  const jordan = await inviteAndJoin(s, annie, 'Jordan Test', 'jordan@test.example');
  const today = localDate(s.now());
  const built = CIRCUITS[0]!.build();
  const draft = (await annie.put(`/api/workouts/${built.id}`, built)).body as Workout;
  const publish = async (audience: Publication['audience'], key: string) =>
    (await annie.post(`/api/workouts/${draft.id}/publish`, { audience, date: today, idempotencyKey: key })).body as Publication;
  const cls = await publish({ type: 'class' }, 'k-class');
  const mayaOnly = await publish({ type: 'person', clientId: maya.id }, 'k-maya');
  return { s, annie, maya, jordan, cls, mayaOnly };
}

describe('live class', () => {
  test('the TV starts a class, presses add to it in order, and a client reads them from the feed', async () => {
    const w = await world();
    const now = w.s.now().getTime();
    const started = await w.annie.post(`/api/live/${w.cls.id}`, { action: 'start', at: now });
    expect(started.status).toBe(200);
    expect(started.body.t).toBe(now);
    w.s.advance(12_000);
    expect((await w.annie.post(`/api/live/${w.cls.id}`, { action: 'pause' })).status).toBe(200);
    // A press stamped earlier than the last one still lands after it (presses stay in order).
    expect((await w.annie.post(`/api/live/${w.cls.id}`, { action: 'resume', at: now - 5000 })).body.t).toBe(now + 12_000);

    const joined = await w.maya.agent.get(`/api/live/${w.cls.id}`);
    expect(joined.status).toBe(200);
    expect(joined.body.feed).toBe(started.body.feed);
    const feed = await w.maya.agent.get(`/api/live/feed/${joined.body.feed}`);
    expect(feed.status).toBe(200);
    expect(feed.body.session.presses.map((p: { a: string }) => p.a)).toEqual(['start', 'pause', 'resume']);
    expect(feed.body.session.id).toBe(started.body.id);
    // Only presses and times: no workout, no people, not even who runs the TV.
    expect(Object.keys(feed.body.session).sort()).toEqual(['id', 'presses']);
    // Cacheable for a second at Vercel's edge, so many phones cost one database read per second.
    expect(feed.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=1');
  });

  test('a fresh start replaces the session; a press with no class running is refused', async () => {
    const w = await world();
    expect((await w.annie.post(`/api/live/${w.cls.id}`, { action: 'skip' })).status).toBe(409);
    const one = (await w.annie.post(`/api/live/${w.cls.id}`, { action: 'start' })).body;
    await w.annie.post(`/api/live/${w.cls.id}`, { action: 'skip' });
    const two = (await w.annie.post(`/api/live/${w.cls.id}`, { action: 'start' })).body;
    expect(two.id).not.toBe(one.id);
    const feed = await w.maya.agent.get(`/api/live/feed/${two.feed}`);
    expect(feed.body.session.presses.map((p: { a: string }) => p.a)).toEqual(['start']);
  });

  test('a Resume carries the TV’s place; with no session (its Start never arrived) it opens one', async () => {
    const w = await world();
    const place = { index: 3, left: 12_345.6 };
    expect((await w.annie.post(`/api/live/${w.cls.id}`, { action: 'resume' })).status).toBe(409); // no place, nothing to join
    const { feed } = (await w.annie.post(`/api/live/${w.cls.id}`, { action: 'resume', place })).body;
    await w.annie.post(`/api/live/${w.cls.id}`, { action: 'pause', place });
    const { presses } = (await w.maya.agent.get(`/api/live/feed/${feed}`)).body.session;
    expect(presses.map((p: { a: string; place?: object }) => [p.a, p.place])).toEqual([['resume', place], ['pause', undefined]]);
    expect((await w.annie.post(`/api/live/${w.cls.id}`, { action: 'resume', place: { index: -1, left: 5 } })).status).toBe(400);
  });

  test('before the TV starts the feed is empty; it is forgotten 4 hours after the last press', async () => {
    const w = await world();
    const { feed } = (await w.maya.agent.get(`/api/live/${w.cls.id}`)).body;
    expect((await w.maya.agent.get(`/api/live/feed/${feed}`)).body).toEqual({ session: null });
    await w.annie.post(`/api/live/${w.cls.id}`, { action: 'start' });
    w.s.advance(4 * 3600 * 1000 + 1000);
    expect((await w.maya.agent.get(`/api/live/feed/${feed}`)).body).toEqual({ session: null });
  });

  test('who may join and who may lead', async () => {
    const w = await world();
    // Another client can't join Maya's own workout: the same 404 as a workout that doesn't exist.
    const notYours = await w.jordan.agent.get(`/api/live/${w.mayaOnly.id}`);
    const missing = await w.jordan.agent.get('/api/live/pub_nope');
    expect(notYours.status).toBe(404);
    expect(notYours.body).toEqual(missing.body);
    expect((await w.maya.agent.get(`/api/live/${w.mayaOnly.id}`)).status).toBe(200);
    // Signed out: no feed id. Clients can't lead.
    expect((await w.s.agent().get(`/api/live/${w.cls.id}`)).status).toBe(401);
    expect((await w.maya.agent.post(`/api/live/${w.cls.id}`, { action: 'start' })).status).toBe(403);
    // Nonsense is refused; a made-up feed id finds nothing.
    expect((await w.annie.post(`/api/live/${w.cls.id}`, { action: 'explode' })).status).toBe(400);
    expect((await w.s.agent().get('/api/live/feed/short')).status).toBe(404);
    expect((await w.s.agent().get(`/api/live/feed/${'A'.repeat(32)}`)).body).toEqual({ session: null });
    // An unpublished workout can't be joined.
    await w.annie.post(`/api/publications/${w.cls.id}/unpublish`);
    expect((await w.maya.agent.get(`/api/live/${w.cls.id}`)).status).toBe(404);
  });

  test('the clock phones line up with is the server’s', async () => {
    const w = await world();
    const r = await w.s.agent().get('/api/live/clock');
    expect(r.status).toBe(200);
    expect(r.body.now).toBe(w.s.now().getTime());
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
});
