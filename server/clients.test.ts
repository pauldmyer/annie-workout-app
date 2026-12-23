import { beforeEach, describe, expect, test, vi } from 'vitest';
import { inviteAndJoin, inviteTokenIn, makeServer, signIn, TRAINER_EMAIL, type Agent, type Server } from './test-kit';
import { HOME_SCREEN_GUIDE_URL } from '../shared/links';

// Luke, Dec 13 2026: trainers edit and remove clients from the Clients page.
let s: Server;
let annie: Agent;
beforeEach(async () => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  s = makeServer();
  annie = await signIn(s, TRAINER_EMAIL);
});
const clients = async () => (await annie.get('/api/clients')).body as { id: string; name: string; email: string; status: string }[];

describe('editing a client', () => {
  test('a new name shows everywhere; a new email is where they sign in next (nothing is sent to either address)', async () => {
    const { agent: maya, id } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const sent = s.outbox.sent.length;
    const r = await annie.put(`/api/clients/${id}`, { name: 'Maya Chen', email: 'Maya.Chen@Test.example' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id, name: 'Maya Chen', email: 'maya.chen@test.example', status: 'joined' });
    expect(s.outbox.sent.length).toBe(sent);
    expect((await clients()).find((c) => c.id === id)).toMatchObject({ name: 'Maya Chen', email: 'maya.chen@test.example' });
    // Still signed in; next time, the new address.
    expect((await maya.get('/api/me')).status).toBe(200);
    const again = await signIn(s, 'maya.chen@test.example');
    expect((await again.get('/api/me')).body).toMatchObject({ name: 'Maya Chen' });
    // The old address no longer reaches anyone: no code is sent to it.
    const before = s.outbox.sent.length;
    await s.agent().post('/api/auth/code', { email: 'maya@test.example' });
    expect(s.outbox.sent.length).toBe(before);
  });

  test('an email already on the roster is refused; a bad one too', async () => {
    const { id } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    await inviteAndJoin(s, annie, 'Rae', 'rae@test.example');
    expect((await annie.put(`/api/clients/${id}`, { email: 'rae@test.example' })).status).toBe(409);
    expect((await annie.put(`/api/clients/${id}`, { email: TRAINER_EMAIL })).status).toBe(409);
    expect((await annie.put(`/api/clients/${id}`, { email: 'not an email' })).status).toBe(400);
    expect((await annie.put(`/api/clients/${id}`, { name: '   ' })).status).toBe(400);
  });

  test('every invite email links the picture guide for the home screen, new or re-sent (Luke, Dec 23 2026)', async () => {
    const s = makeServer();
    const annie = await signIn(s, TRAINER_EMAIL);
    const created = await annie.post('/api/clients', { name: 'Rae Okafor', email: 'rae@test.example' });
    const first = s.outbox.last('rae@test.example')!.text;
    await annie.post('/api/invites', { clientId: created.body.id });
    const again = s.outbox.last('rae@test.example')!.text;
    expect(again).not.toBe(first); // a fresh invite link
    for (const text of [first, again]) {
      expect(text).toContain(HOME_SCREEN_GUIDE_URL);
      expect(text.indexOf('/#/invite/')).toBeLessThan(text.indexOf(HOME_SCREEN_GUIDE_URL)); // the invite comes first
    }
  });

  test('not joined yet: the old invite link stops working (it was for the old address); Re-invite makes a new one', async () => {
    const created = await annie.post('/api/clients', { name: 'Rae', email: 'rae@test.example' });
    const token = inviteTokenIn(created.body.inviteUrl)!;
    const r = await annie.put(`/api/clients/${created.body.id}`, { email: 'rae.b@test.example' });
    expect(r.body.status).toBe('expired');
    expect((await s.agent().get(`/api/invites/${token}`)).status).not.toBe(200);
    const fresh = await annie.post('/api/invites', { clientId: created.body.id });
    expect(fresh.status).toBe(201);
    expect(fresh.body).toMatchObject({ email: 'rae.b@test.example', status: 'invited' });
  });
});

describe('removing a client', () => {
  test('signed out for good, out of every class; workouts sent just to them stay in the schedule', async () => {
    const { agent: maya, id } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const { id: rae } = await inviteAndJoin(s, annie, 'Rae', 'rae@test.example');
    await annie.put('/api/settings', { classes: [{ id: 'k1', name: '6:15 Crew', time: '06:15', memberIds: [id, rae] }] });
    const before = (await annie.get('/api/publications')).body.length;

    const r = await annie.del(`/api/clients/${id}`);
    expect(r.status).toBe(200);
    expect((await maya.get('/api/me')).status).toBe(401);
    expect((await clients()).some((c) => c.id === id)).toBe(false);
    expect((await annie.get('/api/settings')).body.settings.classes[0].memberIds).toEqual([rae]);
    expect((await annie.get('/api/publications')).body.length).toBe(before);
    // Their address can't sign in any more (no code is sent), and inviting them again works.
    const sent = s.outbox.sent.length;
    await s.agent().post('/api/auth/code', { email: 'maya@test.example' });
    expect(s.outbox.sent.length).toBe(sent);
    expect((await annie.post('/api/clients', { name: 'Maya', email: 'maya@test.example' })).status).toBe(201);
  });

  test('trainers only, and only clients: a trainer is removed in Settings → Admin, a client can\'t remove anyone', async () => {
    const { agent: maya, id } = await inviteAndJoin(s, annie, 'Maya', 'maya@test.example');
    const me = (await annie.get('/api/me')).body as { id: string };
    expect((await annie.del(`/api/clients/${me.id}`)).status).toBe(404);
    expect((await annie.put(`/api/clients/${me.id}`, { name: 'X' })).status).toBe(404);
    expect((await maya.del(`/api/clients/${id}`)).status).toBe(403);
    expect((await maya.put(`/api/clients/${id}`, { name: 'X' })).status).toBe(403);
    expect((await annie.del('/api/clients/u_nobody')).status).toBe(404);
  });
});
