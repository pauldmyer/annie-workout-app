import type { Hono } from 'hono';
import { createApp, type Deps } from './app';
import { configFromEnv, stageOf } from './config';
import { keys } from './db/keys';
import { MemoryRedis } from './db/memory';
import type { RedisLike } from './db/redis';
import { Repo } from './db/repo';
import { UpstashRedis, type Fetch } from './db/upstash';
import { ConsoleEmailSender, ResendEmailSender, type EmailSender } from './email';
import { seedDemo } from './seed';
import { BlobVideoStore } from './videos';

// The API as deployed (the Vercel function, server/vercel-function.ts), built from the environment.
// What runs where (docs/ACCOUNTS.md → First deploy):
//
//                 store                       email                        videos
//   production    Upstash (required)          Resend (required)            Vercel Blob if connected
//   preview       Upstash if connected,       the function log (no email   Vercel Blob if connected
//                 else memory (resets)        leaves; codes are read there)
//   development   memory                      the terminal                 —
//
// Nothing here talks to a service until a request needs it; tests pass a fake fetch.

export interface Built {
  deps: Deps;
  /** Fictional demo people instead of real ones (trial versions with DEMO_MODE=1). */
  demo: boolean;
}

export function depsFromEnv(env: Record<string, string | undefined>, opts: { fetch?: Fetch; resendFetch?: ConstructorParameters<typeof ResendEmailSender>[2] } = {}): Built {
  const stage = stageOf(env);
  const config = configFromEnv(env);
  const demo = env.DEMO_MODE === '1';
  // A second, independent lock: sign-in codes on screen only ever on a trial version.
  if (config.showCodeOnScreen && stage !== 'preview') throw new Error('Sign-in codes on screen are for trial versions only.');

  let redis: RedisLike | null = UpstashRedis.fromEnv(env, opts.fetch);
  if (!redis && stage === 'production') throw new Error('No database: connect the Upstash Redis store to Production (KV_REST_API_URL / KV_REST_API_TOKEN).');
  redis ??= new MemoryRedis();

  let email: EmailSender;
  if (stage === 'production') {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error('No email: set RESEND_API_KEY and EMAIL_FROM for Production.');
    email = new ResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM, opts.resendFetch);
  } else {
    // Trial versions never send email: sign-in codes appear in the function log (Vercel → Logs).
    email = new ConsoleEmailSender();
  }

  const videos = env.BLOB_READ_WRITE_TOKEN ? new BlobVideoStore(env.BLOB_READ_WRITE_TOKEN) : undefined;
  return {
    deps: { redis, email, now: () => new Date(), config, storeName: redis instanceof UpstashRedis ? 'upstash' : 'memory', version: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7), videos, emailLive: email instanceof ResendEmailSender },
    demo,
  };
}

/**
 * Each database is marked with the stage that first used it, and a trial version refuses a database
 * marked "production" (Dec 14 2026, security sweep): if Upstash were ever connected to Preview too, a
 * trial version (open to anyone with its link, fictional people, codes on screen) would otherwise run on
 * Annie's real data. Production marks its database on first use and is never refused.
 */
export async function claimStage(redis: RedisLike, stage: string): Promise<void> {
  // Production always claims its database (even one a trial version marked first).
  if (stage === 'production') { await redis.set(keys.stage(), 'production'); return; }
  await redis.set(keys.stage(), stage, { nx: true });
  const owner = await redis.get(keys.stage());
  if (stage !== 'production' && owner === 'production') throw new Error('This database belongs to the live app: a trial version can’t use it. Connect the Upstash store to Production only.');
}

/** The deployed API. With DEMO_MODE=1 (trial versions only) the demo people are added once per database. */
export function deployedApp(env: Record<string, string | undefined>, opts: Parameters<typeof depsFromEnv>[1] = {}): Pick<Hono, 'fetch'> {
  const { deps, demo } = depsFromEnv(env, opts);
  const app = createApp(deps);
  const stage = stageOf(env);
  let checked: Promise<void> | null = null;
  const checkOnce = () => (checked ??= (deps.redis instanceof MemoryRedis ? Promise.resolve() : claimStage(deps.redis, stage)).catch((e) => { checked = null; throw e; }));
  let seeding: Promise<void> | null = null;
  const seedOnce = () => (seeding ??= (async () => {
    if (await deps.redis.set(keys.seeded('demo-people'), new Date().toISOString(), { nx: true })) {
      await seedDemo(new Repo(deps.redis), deps.config.trainerEmails, new Date());
    }
  })().catch((e) => { seeding = null; throw e; }));
  return {
    fetch: async (req: Request, ...rest: unknown[]) => {
      try { await checkOnce(); } catch (e) {
        console.error('[stage]', (e as Error).message);
        return Response.json({ error: 'This trial version isn’t set up safely.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
      }
      if (demo) await seedOnce();
      return app.fetch(req, ...(rest as []));
    },
  } as Pick<Hono, 'fetch'>;
}
