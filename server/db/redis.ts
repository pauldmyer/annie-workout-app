// The only storage interface the API uses. It is a small, Upstash-compatible subset of Redis,
// so the memory driver (dev and tests) and the Upstash driver (production, HANDOFF step 7)
// are interchangeable. Values are always strings; documents are JSON parsed with zod on read.
//
// Drivers: server/db/memory.ts and server/db/upstash.ts (Upstash's REST API over fetch: raw strings,
// no SDK). Both pass the same contract (server/db/redis-contract.ts, run by redis.test.ts).

export interface SetOptions {
  /** Only set if the key does not exist (SET NX). */
  nx?: boolean;
  /** Expire after this many seconds (SET EX). */
  ex?: number;
}

export interface RedisLike {
  get(key: string): Promise<string | null>;
  mget(keys: string[]): Promise<(string | null)[]>;
  /** Returns true if the value was written (false when `nx` and the key already exists). */
  set(key: string, value: string, opts?: SetOptions): Promise<boolean>;
  del(keys: string[]): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<boolean>;
  sadd(key: string, members: string[]): Promise<number>;
  srem(key: string, members: string[]): Promise<number>;
  smembers(key: string): Promise<string[]>;
}
