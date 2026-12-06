import { describe, expect, test } from 'vitest';
import type { RedisLike } from './redis';

// The behaviour every RedisLike driver must have, whatever is behind it. server/db/redis.test.ts
// runs it against the memory driver (dev, tests) and the Upstash driver (production).
// `advance` moves the driver's clock, for expiry.

export function redisContract(name: string, make: () => { redis: RedisLike; advance(ms: number): void }) {
  describe(`RedisLike contract: ${name}`, () => {
    test('strings: set and get; a missing key is null; values come back exactly as stored', async () => {
      const { redis } = make();
      expect(await redis.get('a')).toBeNull();
      expect(await redis.set('a', '{"x":1}')).toBe(true);
      expect(await redis.get('a')).toBe('{"x":1}'); // raw string, never parsed
      expect(await redis.set('a', 'two')).toBe(true);
      expect(await redis.get('a')).toBe('two');
      expect(await redis.set('unicode', 'Annie’s “Squat – Curl” ✓')).toBe(true);
      expect(await redis.get('unicode')).toBe('Annie’s “Squat – Curl” ✓');
    });
    test('mget keeps the order, with null for missing keys; an empty list is empty', async () => {
      const { redis } = make();
      await redis.set('k1', '1');
      await redis.set('k3', '3');
      expect(await redis.mget(['k1', 'k2', 'k3'])).toEqual(['1', null, '3']);
      expect(await redis.mget([])).toEqual([]);
    });
    test('set NX writes only when the key is absent (the idempotent-publish rule)', async () => {
      const { redis } = make();
      expect(await redis.set('idem', 'first', { nx: true })).toBe(true);
      expect(await redis.set('idem', 'second', { nx: true })).toBe(false);
      expect(await redis.get('idem')).toBe('first');
    });
    test('set EX expires the key; NX works again after it expires', async () => {
      const { redis, advance } = make();
      expect(await redis.set('code', '123456', { ex: 60, nx: true })).toBe(true);
      advance(59_000);
      expect(await redis.get('code')).toBe('123456');
      advance(2_000);
      expect(await redis.get('code')).toBeNull();
      expect(await redis.set('code', 'again', { nx: true })).toBe(true);
    });
    test('del counts only keys that existed; an empty list deletes nothing', async () => {
      const { redis } = make();
      await redis.set('d1', 'x');
      await redis.sadd('d2', ['m']);
      expect(await redis.del(['d1', 'd2', 'nope'])).toBe(2);
      expect(await redis.get('d1')).toBeNull();
      expect(await redis.del([])).toBe(0);
    });
    test('incr starts from nothing and counts up (attempt limits, versions)', async () => {
      const { redis } = make();
      expect(await redis.incr('n')).toBe(1);
      expect(await redis.incr('n')).toBe(2);
      expect(await redis.get('n')).toBe('2');
    });
    test('expire: false for a missing key; a counter given a window expires with it', async () => {
      const { redis, advance } = make();
      expect(await redis.expire('missing', 10)).toBe(false);
      await redis.incr('tries');
      expect(await redis.expire('tries', 10)).toBe(true);
      expect(await redis.incr('tries')).toBe(2);
      advance(11_000);
      expect(await redis.get('tries')).toBeNull();
      expect(await redis.incr('tries')).toBe(1);
    });
    test('sets: sadd and srem count real changes; smembers lists them; an emptied set is gone', async () => {
      const { redis } = make();
      expect(await redis.smembers('s')).toEqual([]);
      expect(await redis.sadd('s', ['a', 'b', 'a'])).toBe(2);
      expect(await redis.sadd('s', ['b', 'c'])).toBe(1);
      expect((await redis.smembers('s')).sort()).toEqual(['a', 'b', 'c']);
      expect(await redis.srem('s', ['a', 'zzz'])).toBe(1);
      expect(await redis.srem('s', ['b', 'c'])).toBe(2);
      expect(await redis.smembers('s')).toEqual([]);
      expect(await redis.set('s', 'now a string', { nx: true })).toBe(true); // no key left behind
      expect(await redis.sadd('t', [])).toBe(0);
      expect(await redis.srem('t', [])).toBe(0);
    });
  });
}
