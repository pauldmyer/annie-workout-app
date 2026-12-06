import type { RedisLike, SetOptions } from './redis';

// RedisLike on Upstash Redis (production, HANDOFF step 7), over Upstash's REST API with plain
// fetch: no SDK, nothing to configure, and values stay raw strings (every document still goes
// through zod when read). The database is created inside Paul's Vercel project (docs/ACCOUNTS.md);
// Vercel adds its address and token to the environment. `fetch` is injectable: the unit tests
// run the shared RedisLike contract against a fake Upstash, never the network.
//
// Protocol: POST <url> with a JSON array ["SET", "key", "value", "NX", "EX", "60"] and
// "Authorization: Bearer <token>"; the answer is {"result": …} or {"error": "…"}.

export type Fetch = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export class UpstashError extends Error {}

export class UpstashRedis implements RedisLike {
  private readonly url: string;
  constructor(url: string, private readonly token: string, private readonly fetchFn: Fetch = fetch as unknown as Fetch, private readonly timeoutMs = 10_000) {
    if (!/^https:\/\//.test(url)) throw new UpstashError('The Upstash REST URL must start with https://');
    if (!token) throw new UpstashError('The Upstash REST token is missing');
    this.url = url.replace(/\/+$/, '');
  }

  /** From Vercel's environment: the Marketplace names (KV_REST_API_*) or Upstash's own (UPSTASH_REDIS_REST_*). */
  static fromEnv(env: Record<string, string | undefined>, fetchFn?: Fetch): UpstashRedis | null {
    const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
    const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
    return url && token ? new UpstashRedis(url, token, fetchFn) : null;
  }

  private async cmd<T>(...args: (string | number)[]): Promise<T> {
    let res: Awaited<ReturnType<Fetch>>;
    try {
      res = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(args.map(String)),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      throw new UpstashError(`Upstash not reachable (${args[0]}): ${(e as Error).message}`);
    }
    const body = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
    if (!res.ok || !body || body.error !== undefined) throw new UpstashError(`Upstash ${args[0]} failed (${res.status}): ${body?.error ?? 'no answer'}`);
    return body.result as T;
  }

  get(key: string) { return this.cmd<string | null>('GET', key); }
  async mget(keys: string[]) { return keys.length ? this.cmd<(string | null)[]>('MGET', ...keys) : []; }
  async set(key: string, value: string, opts: SetOptions = {}) {
    const args: (string | number)[] = ['SET', key, value];
    if (opts.nx) args.push('NX');
    if (opts.ex) args.push('EX', opts.ex);
    return (await this.cmd<string | null>(...args)) === 'OK';
  }
  async del(keys: string[]) { return keys.length ? this.cmd<number>('DEL', ...keys) : 0; }
  incr(key: string) { return this.cmd<number>('INCR', key); }
  async expire(key: string, seconds: number) { return (await this.cmd<number>('EXPIRE', key, seconds)) === 1; }
  async sadd(key: string, members: string[]) { return members.length ? this.cmd<number>('SADD', key, ...members) : 0; }
  async srem(key: string, members: string[]) { return members.length ? this.cmd<number>('SREM', key, ...members) : 0; }
  smembers(key: string) { return this.cmd<string[]>('SMEMBERS', key); }
}
