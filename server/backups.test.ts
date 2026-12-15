import { describe, expect, test } from 'vitest';
import { localDate } from '../shared/dates';
import { BACKUPS_KEPT, MemoryBackupStore, overflow } from './backups';
import { inviteAndJoin, makeServer, signIn, TRAINER_EMAIL } from './test-kit';

// Automatic nightly backups (Luke, Dec 15 2026): Vercel calls /api/cron/backup once a night; it saves the
// same file "Download a backup" gives to private storage, once a day, and keeps the newest 30. Trainers
// list and download them; nobody else can.

const DAY = 24 * 3600 * 1000;

describe('automatic nightly backups', () => {
  test('the nightly call saves today’s backup once, and it is the same file "Download a backup" gives', async () => {
    const s = makeServer();
    const annie = await signIn(s, TRAINER_EMAIL);
    const anon = s.agent();
    const first = await anon.get('/api/cron/backup');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, made: true, day: localDate(s.now()), kept: 1 });
    // Again the same day (Vercel retrying, or anyone calling it): nothing new.
    expect((await anon.get('/api/cron/backup')).body).toMatchObject({ ok: true, made: false });

    const list = await annie.get('/api/backups');
    expect(list.body.enabled).toBe(true);
    expect(list.body.files.map((f: { name: string }) => f.name)).toEqual([`annie-workouts-${localDate(s.now())}.json`]);
    expect(list.body.last).toMatchObject({ name: `annie-workouts-${localDate(s.now())}.json` });

    const saved = await annie.get(`/api/backups/annie-workouts-${localDate(s.now())}.json`);
    expect(saved.status).toBe(200);
    expect(saved.headers.get('content-disposition')).toContain(`annie-workouts-${localDate(s.now())}.json`);
    const exported = (await annie.get('/api/export')).body;
    const backup = JSON.parse(saved.text);
    expect({ ...backup, exportedAt: 'x' }).toEqual({ ...exported, exportedAt: 'x' });
    expect(backup.app).toBe('annie-workout-app');
  });

  test(`it keeps the newest ${BACKUPS_KEPT} and deletes older ones`, async () => {
    const s = makeServer();
    const annie = await signIn(s, TRAINER_EMAIL);
    const days: string[] = [];
    for (let i = 0; i < BACKUPS_KEPT + 3; i++) {
      expect((await s.agent().get('/api/cron/backup')).body.made).toBe(true);
      days.push(localDate(s.now()));
      s.advance(DAY);
    }
    const names = (await annie.get('/api/backups')).body.files.map((f: { name: string }) => f.name);
    expect(names).toHaveLength(BACKUPS_KEPT);
    expect(names[0]).toBe(`annie-workouts-${days.at(-1)}.json`);
    expect(names).not.toContain(`annie-workouts-${days[0]}.json`);
    expect(names).not.toContain(`annie-workouts-${days[2]}.json`);
    expect(names).toContain(`annie-workouts-${days[3]}.json`);
  });

  test('two calls at once make one backup', async () => {
    const store = new MemoryBackupStore();
    let puts = 0;
    const counting = Object.assign(Object.create(Object.getPrototypeOf(store)), store, { put: async (n: string, b: string) => { puts++; await store.put(n, b); } });
    const s = makeServer({}, { backups: counting });
    const [a, b] = await Promise.all([s.agent().get('/api/cron/backup'), s.agent().get('/api/cron/backup')]);
    expect([a.body.made, b.body.made].filter(Boolean)).toHaveLength(1);
    expect(puts).toBe(1);
  });

  test('only trainers can list or download them; a made-up name is a 404', async () => {
    const s = makeServer();
    const annie = await signIn(s, TRAINER_EMAIL);
    const maya = await inviteAndJoin(s, annie, 'Maya Test', 'maya@test.example');
    await s.agent().get('/api/cron/backup');
    const name = `annie-workouts-${localDate(s.now())}.json`;
    expect((await s.agent().get('/api/backups')).status).toBe(401);
    expect((await s.agent().get(`/api/backups/${name}`)).status).toBe(401);
    expect((await maya.agent.get('/api/backups')).status).toBe(403);
    expect((await maya.agent.get(`/api/backups/${name}`)).status).toBe(403);
    expect((await annie.get('/api/backups/annie-workouts-1999-01-01.json')).status).toBe(404);
    expect((await annie.get('/api/backups/..%2F..%2Fsecrets.json')).status).toBe(404);
    expect((await annie.get('/api/backups/notes.txt')).status).toBe(404);
  });

  test('the health check shows the last backup’s day (only the day), and nothing when no storage is connected', async () => {
    const s = makeServer();
    expect((await s.agent().get('/api/health')).body.lastBackup).toBeNull();
    await s.agent().get('/api/cron/backup');
    const h = (await s.agent().get('/api/health')).body;
    expect(h.lastBackup).toBe(localDate(s.now()));

    const none = makeServer({}, { backups: null });
    expect('lastBackup' in (await none.agent().get('/api/health')).body).toBe(false);
    const cron = await none.agent().get('/api/cron/backup');
    expect(cron.status).toBe(503);
    expect(cron.body.made).toBe(false);
    const annie = await signIn(none, TRAINER_EMAIL);
    expect((await annie.get('/api/backups')).body).toEqual({ enabled: false, last: null, files: [] });
  });

  test('overflow() lists everything after the newest 30', () => {
    const files = Array.from({ length: 33 }, (_, i) => ({ name: `annie-workouts-2026-01-${String(i + 1).padStart(2, '0')}.json`, sizeBytes: 1, at: '' }));
    expect(overflow(files)).toEqual(['annie-workouts-2026-01-03.json', 'annie-workouts-2026-01-02.json', 'annie-workouts-2026-01-01.json']);
  });
});
