import type { RedisLike, SetOptions } from './redis';

// In-process RedisLike for `npm run dev`, Playwright and unit tests. Data lives as long as the
// process, unless `npm run dev` saves it to a file (server/dev-store.ts: snapshot/restore and
// onChange). The clock is injectable so tests can move past code and session expiry.

type Entry = { value: string | Set<string>; expiresAt?: number };

/** A saved copy of the whole store (JSON-safe). Expiry times are absolute (ms since 1970). */
export interface MemorySnapshot {
  version: 1;
  entries: [key: string, entry: { s?: string; set?: string[]; exp?: number }][];
}

export class MemoryRedis implements RedisLike {
  private data = new Map<string, Entry>();
  /** Called after every change (dev: save to the file). */
  onChange: (() => void) | null = null;
  constructor(private now: () => number = Date.now) {}
  private changed() { this.onChange?.(); }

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
    this.changed();
    return true;
  }
  async del(keys: string[]) {
    let n = 0;
    for (const k of keys) if (this.entry(k) && this.data.delete(k)) n++;
    if (n) this.changed();
    return n;
  }
  async incr(key: string) {
    const cur = this.str(key);
    const next = (cur === null ? 0 : Number.parseInt(cur, 10)) + 1;
    if (Number.isNaN(next)) throw new Error(`ERR value at ${key} is not an integer`);
    const e = this.entry(key);
    this.data.set(key, { value: String(next), expiresAt: e?.expiresAt });
    this.changed();
    return next;
  }
  async expire(key: string, seconds: number) {
    const e = this.entry(key);
    if (!e) return false;
    e.expiresAt = this.now() + seconds * 1000;
    this.changed();
    return true;
  }
  async sadd(key: string, members: string[]) {
    const s = this.setOf(key, true)!;
    let n = 0;
    for (const m of members) if (!s.has(m)) { s.add(m); n++; }
    if (n) this.changed();
    return n;
  }
  async srem(key: string, members: string[]) {
    const s = this.setOf(key, false);
    if (!s) return 0;
    let n = 0;
    for (const m of members) if (s.delete(m)) n++;
    if (!s.size) this.data.delete(key); // like Redis: an empty set is no key at all
    if (n) this.changed();
    return n;
  }
  async smembers(key: string) { return [...(this.setOf(key, false) ?? [])]; }

  /** Dev/test only: wipe everything. Not part of RedisLike, so production code can't call it. */
  flushAll() { this.data.clear(); this.changed(); }
  /** Dev only: the whole store, for saving to a file (expired keys left out). */
  snapshot(): MemorySnapshot {
    const entries: MemorySnapshot['entries'] = [];
    for (const k of this.keys()) {
      const e = this.data.get(k)!;
      entries.push([k, { ...(typeof e.value === 'string' ? { s: e.value } : { set: [...e.value] }), ...(e.expiresAt !== undefined ? { exp: e.expiresAt } : {}) }]);
    }
    return { version: 1, entries };
  }
  /** Dev only: replace everything with a saved copy. Keys already expired are skipped. */
  restore(snap: MemorySnapshot) {
    if (snap?.version !== 1 || !Array.isArray(snap.entries)) throw new Error('Not a dev store snapshot');
    this.data.clear();
    for (const [k, e] of snap.entries) {
      if (e.exp !== undefined && e.exp <= this.now()) continue;
      this.data.set(k, { value: e.set ? new Set(e.set) : (e.s ?? ''), expiresAt: e.exp });
    }
  }
  /** Test only: every live key, for checking that all keys come from keys.ts. */
  keys(): string[] { return [...this.data.keys()].filter((k) => this.entry(k)); }
}
