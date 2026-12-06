import { MemoryRedis } from './memory';
import type { Fetch } from './upstash';

// Tests only: a stand-in for Upstash's REST endpoint, so the Upstash driver runs the same
// RedisLike contract as the memory driver without any network. It checks the token, reads the
// command array exactly as Upstash would, and answers {"result": …} / {"error": …} with Redis's
// replies ("OK" or null for SET, integers for counts).

export function fakeUpstash(token: string, now: () => number = Date.now) {
  const db = new MemoryRedis(now);
  const calls: string[][] = [];
  const fetchFn: Fetch = async (_url, init) => {
    const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
    if (init.headers.authorization !== `Bearer ${token}`) return reply(401, { error: 'WRONGPASS invalid password' });
    const args = JSON.parse(init.body) as string[];
    if (!Array.isArray(args) || args.some((a) => typeof a !== 'string')) return reply(400, { error: 'ERR bad request' });
    calls.push(args);
    const [cmd, ...rest] = args;
    try {
      switch (cmd) {
        case 'GET': return reply(200, { result: await db.get(rest[0]!) });
        case 'MGET': return reply(200, { result: await db.mget(rest) });
        case 'SET': {
          const [key, value, ...opts] = rest;
          const nx = opts.includes('NX');
          const exAt = opts.indexOf('EX');
          const ok = await db.set(key!, value!, { nx, ex: exAt >= 0 ? Number(opts[exAt + 1]) : undefined });
          return reply(200, { result: ok ? 'OK' : null });
        }
        case 'DEL': return reply(200, { result: await db.del(rest) });
        case 'INCR': return reply(200, { result: await db.incr(rest[0]!) });
        case 'EXPIRE': return reply(200, { result: (await db.expire(rest[0]!, Number(rest[1]))) ? 1 : 0 });
        case 'SADD': return reply(200, { result: await db.sadd(rest[0]!, rest.slice(1)) });
        case 'SREM': return reply(200, { result: await db.srem(rest[0]!, rest.slice(1)) });
        case 'SMEMBERS': return reply(200, { result: await db.smembers(rest[0]!) });
        default: return reply(400, { error: `ERR unknown command '${cmd}'` });
      }
    } catch (e) {
      return reply(400, { error: (e as Error).message });
    }
  };
  return { fetchFn, calls, db };
}
