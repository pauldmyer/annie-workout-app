import { describe, expect, test } from 'vitest';
import { fakeUpstash } from './fake-upstash';
import { MemoryRedis } from './memory';
import { redisContract } from './redis-contract';
import { UpstashError, UpstashRedis } from './upstash';

// Both drivers behind RedisLike pass the same contract. The Upstash one talks to a fake
// Upstash endpoint (server/db/fake-upstash.ts): no network, no account, no key.

redisContract('memory', () => {
  let t = 1_700_000_000_000;
  return { redis: new MemoryRedis(() => t), advance: (ms) => { t += ms; } };
});

redisContract('upstash (fake endpoint)', () => {
  let t = 1_700_000_000_000;
  const fake = fakeUpstash('test-token', () => t);
  return { redis: new UpstashRedis('https://fake.upstash.io', 'test-token', fake.fetchFn), advance: (ms) => { t += ms; } };
});

describe('the Upstash driver', () => {
  test('sends each command as Upstash expects: one JSON array of strings, with the bearer token', async () => {
    const fake = fakeUpstash('tok');
    const r = new UpstashRedis('https://x.upstash.io/', 'tok', fake.fetchFn);
    await r.set('k', 'v', { nx: true, ex: 30 });
    await r.mget(['a', 'b']);
    await r.mget([]); // nothing to ask: no request
    expect(fake.calls).toEqual([['SET', 'k', 'v', 'NX', 'EX', '30'], ['MGET', 'a', 'b']]);
  });
  test('a wrong token, an Upstash error or no connection is an error, never a silent empty answer', async () => {
    const fake = fakeUpstash('right');
    await expect(new UpstashRedis('https://x.upstash.io', 'wrong', fake.fetchFn).get('k')).rejects.toThrow(/WRONGPASS/);
    await fake.fetchFn('', { method: 'POST', headers: { authorization: 'Bearer right' }, body: JSON.stringify(['SADD', 'w', 'm']) });
    await expect(new UpstashRedis('https://x.upstash.io', 'right', fake.fetchFn).get('w')).rejects.toThrow(UpstashError); // WRONGTYPE
    const offline = new UpstashRedis('https://x.upstash.io', 'right', async () => { throw new Error('getaddrinfo ENOTFOUND'); });
    await expect(offline.get('k')).rejects.toThrow(/not reachable/);
  });
  test('built from Vercel’s variables: the Marketplace names or Upstash’s own; nothing without both', () => {
    expect(UpstashRedis.fromEnv({ KV_REST_API_URL: 'https://a.upstash.io', KV_REST_API_TOKEN: 't' })).toBeInstanceOf(UpstashRedis);
    expect(UpstashRedis.fromEnv({ UPSTASH_REDIS_REST_URL: 'https://a.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' })).toBeInstanceOf(UpstashRedis);
    expect(UpstashRedis.fromEnv({ KV_REST_API_URL: 'https://a.upstash.io' })).toBeNull();
    expect(() => new UpstashRedis('http://insecure', 't')).toThrow(/https/);
  });
});
