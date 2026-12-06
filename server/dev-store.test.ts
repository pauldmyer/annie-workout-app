import { describe, expect, test } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app';
import { devConfig } from './config';
import { MemoryRedis } from './db/memory';
import { Repo } from './db/repo';
import { devPersistEnabled, persistDevStore } from './dev-store';
import { MemoryOutbox } from './email';
import { seedDemo } from './seed';
import { Agent } from './test-kit';
import type { Exercise } from '../shared/types';

// npm run dev keeps the memory store in private/dev-store-<port>.json: stopping and starting the
// dev server must keep Annie's picture reviews; Reset must still clear everything.

const config = devConfig();
/** One "dev server": a memory store kept in `file`, seeded only if there was nothing to load. */
async function devServer(file: string) {
  const redis = new MemoryRedis();
  const store = persistDevStore(redis, file, { delayMs: 5 });
  if (!store.loaded) await seedDemo(new Repo(redis), config.trainerEmails, new Date());
  const app = createApp({ redis, email: new MemoryOutbox(), now: () => new Date(), config, storeName: 'memory' });
  const annie = new Agent(app);
  const users = (await annie.call('GET', '/api/dev/users')).body as { id: string; role: string }[];
  await annie.call('POST', '/api/dev/login', { userId: users.find((u) => u.role === 'trainer')!.id });
  return { redis, store, annie };
}
const goblet = async (a: Agent) => ((await a.call('GET', '/api/exercises')).body as Exercise[]).find((e) => e.id === 'goblet-squat')!;

describe('the dev store survives a restart', () => {
  test('snapshot and restore keep strings, sets and expiry; expired keys are dropped', async () => {
    let t = 1_000;
    const a = new MemoryRedis(() => t);
    await a.set('s', 'v');
    await a.set('ttl', 'x', { ex: 10 });
    await a.set('gone', 'x', { ex: 1 });
    await a.sadd('set', ['a', 'b']);
    const snap = JSON.parse(JSON.stringify(a.snapshot()));
    t = 3_000; // "gone" has expired by the time the copy is loaded
    const b = new MemoryRedis(() => t);
    b.restore(snap);
    expect(await b.get('s')).toBe('v');
    expect(await b.get('ttl')).toBe('x');
    expect(await b.get('gone')).toBeNull();
    expect((await b.smembers('set')).sort()).toEqual(['a', 'b']);
    t = 12_000;
    expect(await b.get('ttl')).toBeNull();
  });

  test('Annie’s review and note are still there after stopping and starting; Reset clears them', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'annie-dev-store-'));
    const file = join(dir, 'dev-store-5173.json');
    const first = await devServer(file);
    expect(first.store.loaded).toBe(false); // nothing saved yet: fresh demo data
    const e = await goblet(first.annie);
    const review = { status: 'change' as const, note: 'Knees further forward', at: '2026-12-06T10:00:00.000Z', v: 'abc' };
    expect((await first.annie.call('PUT', '/api/exercises/goblet-squat', { ...e, artReview: review })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 30)); // saved after every change (batched over a few ms)
    first.store.close(); // the dev server stops

    const second = await devServer(file);
    expect(second.store.loaded).toBe(true);
    expect((await goblet(second.annie)).artReview).toEqual(review);

    // Reset (the dev bar, after its confirmation) clears everything, and that's what is kept.
    expect((await second.annie.call('POST', '/api/dev/seed', {})).status).toBe(200);
    second.store.close();
    const third = await devServer(file);
    expect(third.store.loaded).toBe(true);
    expect((await goblet(third.annie)).artReview).toBeUndefined();
    third.store.close();
  });

  test('a damaged file is set aside, and the server starts with fresh demo data', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'annie-dev-store-'));
    const file = join(dir, 'dev-store-5173.json');
    writeFileSync(file, '{ not json');
    const s = await devServer(file);
    expect(s.store.loaded).toBe(false);
    expect(readdirSync(dir).some((f) => f.includes('.damaged-'))).toBe(true);
    expect((await goblet(s.annie)).name).toBe('Goblet Squat');
    s.store.flush();
    expect(existsSync(file)).toBe(true);
    s.store.close();
  });

  test('only npm run dev saves: never under Vitest or Playwright (ANNIE_DEV_PERSIST=0)', () => {
    expect(devPersistEnabled({})).toBe(true);
    expect(devPersistEnabled({ VITEST: 'true' })).toBe(false);
    expect(devPersistEnabled({ ANNIE_DEV_PERSIST: '0' })).toBe(false);
  });
});
