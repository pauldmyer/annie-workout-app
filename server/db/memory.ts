import type { RedisLike, SetOptions } from './redis';

// In-process RedisLike for `npm run dev`, Playwright and unit tests. Data lives only as long
// as the process. The clock is injectable so tests can move past code and session expiry.

type Entry = { value: string | Set<string>; expiresAt?: number };

export class MemoryRedis implements RedisLike {
  private data = new Map<string, Entry>();
  constructor(private now: () => number = Date.now) {}

  private entry(key: string): Entry | undefined {
    const e = this.data.get(key);
    if (e?.expiresAt !== undefined && e.expiresAt <= this.now()) {
      this.data.delete(key);
      return undefined;
    }
    return e;
  }
  private str(key: string): string | null {
    const e = this.entry(key);
    if (!e) return null;
    if (typeof e.value !== 'string') throw new Error(`WRONGTYPE ${key} holds a set`);
    return e.value;
  }
  private setOf(key: string, create: boolean): Set<string> | undefined {
    const e = this.entry(key);
    if (e && typeof e.value === 'string') throw new Error(`WRONGTYPE ${key} holds a string`);
    if (e) return e.value as Set<string>;
    if (!create) return undefined;
    const s = new Set<string>();
    this.data.set(key, { value: s });
    return s;
  }

  async get(key: string) { return this.str(key); }
  async mget(keys: string[]) { return keys.map((k) => this.str(k)); }
  async set(key: string, value: string, opts: SetOptions = {}) {
    if (opts.nx && this.entry(key)) return false;
    this.data.set(key, { value, expiresAt: opts.ex ? this.now() + opts.ex * 1000 : undefined });
    return true;
  }
  async del(keys: string[]) {
    let n = 0;
    for (const k of keys) if (this.entry(k) && this.data.delete(k)) n++;
    return n;
  }
  async incr(key: string) {
    const cur = this.str(key);
    const next = (cur === null ? 0 : Number.parseInt(cur, 10)) + 1;
    if (Number.isNaN(next)) throw new Error(`ERR value at ${key} is not an integer`);
    const e = this.entry(key);
    this.data.set(key, { value: String(next), expiresAt: e?.expiresAt });
    return next;
  }
  async expire(key: string, seconds: number) {
    const e = this.entry(key);
    if (!e) return false;
    e.expiresAt = this.now() + seconds * 1000;
    return true;
  }
  async sadd(key: string, members: string[]) {
    const s = this.setOf(key, true)!;
    let n = 0;
    for (const m of members) if (!s.has(m)) { s.add(m); n++; }
    return n;
  }
  async srem(key: string, members: string[]) {
    const s = this.setOf(key, false);
    if (!s) return 0;
    let n = 0;
    for (const m of members) if (s.delete(m)) n++;
    return n;
  }
  async smembers(key: string) { return [...(this.setOf(key, false) ?? [])]; }

  /** Dev/test only: wipe everything. Not part of RedisLike, so production code can't call it. */
  flushAll() { this.data.clear(); }
  /** Test only: every live key, for checking that all keys come from keys.ts. */
  keys(): string[] { return [...this.data.keys()].filter((k) => this.entry(k)); }
}
