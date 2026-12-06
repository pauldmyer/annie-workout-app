import { describe, expect, test, vi } from 'vitest';
import { fakeUpstash } from './db/fake-upstash';
import { MemoryRedis } from './db/memory';
import { UpstashRedis } from './db/upstash';
import { ConsoleEmailSender, ResendEmailSender } from './email';
import { deployedApp, depsFromEnv } from './production';
import { BlobVideoStore } from './videos';

// The deployed API (server/vercel-function.ts → server/production.ts): which store, email and video storage each
// stage uses, and what it refuses to start without. No network: Upstash is a fake endpoint, Resend
// a fake fetch that records the request. Nothing is ever sent.

const SECRET = 'x'.repeat(40);
const UP = { KV_REST_API_URL: 'https://fake.upstash.io', KV_REST_API_TOKEN: 'tok' };
const PROD = { VERCEL_ENV: 'production', AUTH_SECRET: SECRET, APP_URL: 'https://workouts.example.com', TRAINER_EMAILS: 'annie@example.com', RESEND_API_KEY: 're_test', EMAIL_FROM: 'Annie <workouts@example.com>', ...UP };
const without = (k: keyof typeof PROD) => { const e: Record<string, string> = { ...PROD }; delete e[k]; return e; };
const noNetwork = (async () => { throw new Error('no network in tests'); }) as never;

describe('production refuses to start without what it needs (naming the setting, never its value)', () => {
  test.each([
    ['AUTH_SECRET', /AUTH_SECRET/],
    ['APP_URL', /APP_URL/],
    ['TRAINER_EMAILS', /TRAINER_EMAILS/],
    ['KV_REST_API_URL', /Upstash/],
    ['RESEND_API_KEY', /RESEND_API_KEY/],
    ['EMAIL_FROM', /EMAIL_FROM/],
  ] as const)('without %s', (k, msg) => {
    expect(() => depsFromEnv(without(k), { fetch: noNetwork, resendFetch: noNetwork })).toThrow(msg);
  });
  test('a short AUTH_SECRET, and DEMO_MODE in production, are refused too', () => {
    expect(() => depsFromEnv({ ...PROD, AUTH_SECRET: 'short' })).toThrow(/AUTH_SECRET/);
    expect(() => depsFromEnv({ ...PROD, DEMO_MODE: '1' })).toThrow(/DEMO_MODE/);
    const e = (() => { try { depsFromEnv({ ...PROD, AUTH_SECRET: 'tooshort-secret-value' }); } catch (x) { return (x as Error).message; } })();
    expect(e).not.toContain('tooshort-secret-value');
  });
});

describe('what each stage uses', () => {
  test('production: Upstash, Resend, Blob when connected; secure cookies; nothing contacted yet', () => {
    const { deps } = depsFromEnv({ ...PROD, BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_x', VERCEL_GIT_COMMIT_SHA: 'abcdef1234' }, { fetch: noNetwork, resendFetch: noNetwork });
    expect(deps.redis).toBeInstanceOf(UpstashRedis);
    expect(deps.email).toBeInstanceOf(ResendEmailSender);
    expect(deps.videos).toBeInstanceOf(BlobVideoStore);
    expect(deps.config.cookieSecure).toBe(true);
    expect(deps.config.devTools).toBe(false);
    expect(deps).toMatchObject({ storeName: 'upstash', version: 'abcdef1' });
  });
  test('trial version (preview) without a database: memory, emails only in the log, its own address', () => {
    const { deps } = depsFromEnv({ VERCEL_ENV: 'preview', AUTH_SECRET: SECRET, VERCEL_BRANCH_URL: 'annie-git-pwa.vercel.app', RESEND_API_KEY: 're_x', EMAIL_FROM: 'a@b.co' });
    expect(deps.redis).toBeInstanceOf(MemoryRedis);
    expect(deps.email).toBeInstanceOf(ConsoleEmailSender); // never Resend on a trial version
    expect(deps.config.appUrl).toBe('https://annie-git-pwa.vercel.app');
    expect(deps.config.cookieSecure).toBe(true);
    expect(() => depsFromEnv({ VERCEL_ENV: 'preview' })).toThrow(/AUTH_SECRET/);
  });
  test('trial version with DEMO_MODE=1: the demo people, added once; sign in with the code from the log', async () => {
    const fake = fakeUpstash('tok');
    const env = { VERCEL_ENV: 'preview', AUTH_SECRET: SECRET, VERCEL_URL: 'annie-abc.vercel.app', DEMO_MODE: '1', ...UP };
    const app = deployedApp(env, { fetch: fake.fetchFn });
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((m: string) => { logs.push(String(m)); });
    try {
      const code = await app.fetch(new Request('https://annie-abc.vercel.app/api/auth/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'maya@example.com' }) }));
      expect(code.status).toBe(200);
      const sent = logs.find((l) => l.includes('maya@example.com'))!;
      const digits = /\b(\d{6})\b/.exec(sent)![1];
      const verify = await app.fetch(new Request('https://annie-abc.vercel.app/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'maya@example.com', code: digits }) }));
      expect(verify.status).toBe(200);
      expect(verify.headers.get('set-cookie')).toMatch(/Secure/);
    } finally { spy.mockRestore(); }
    // A second instance of the function (same database) doesn't add the demo people again.
    const { keys } = await import('./db/keys');
    const people = async () => (await fake.db.smembers(keys.users())).length;
    const pubs = async () => fake.db.keys().filter((k) => k.includes(':pub:') && !k.endsWith(':status')).length;
    const [u1, p1] = [await people(), await pubs()];
    expect(u1).toBeGreaterThan(0);
    expect(p1).toBeGreaterThan(0);
    await deployedApp(env, { fetch: fake.fetchFn }).fetch(new Request('https://annie-abc.vercel.app/api/health'));
    expect([await people(), await pubs()]).toEqual([u1, p1]);
  });
});

describe('the Resend sender', () => {
  test('posts one email to Resend with the key; the text is never logged', async () => {
    const seen: { url: string; headers: Record<string, string>; body: string }[] = [];
    const fake = async (url: string, init: { headers: Record<string, string>; body: string }) => { seen.push({ url, ...init }); return { ok: true, status: 200, text: async () => '{"id":"e_1"}' }; };
    const log = vi.spyOn(console, 'log');
    await new ResendEmailSender('re_key', 'Annie <workouts@example.com>', fake as never).send({ to: 'maya@example.com', subject: 'Your code', text: 'Code: 123456' });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe('https://api.resend.com/emails');
    expect(seen[0]!.headers.authorization).toBe('Bearer re_key');
    expect(JSON.parse(seen[0]!.body)).toEqual({ from: 'Annie <workouts@example.com>', to: ['maya@example.com'], subject: 'Your code', text: 'Code: 123456' });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
  test('a refusal or no connection is an error (the sign-in screen says so); bad settings are refused', async () => {
    const refuse = async () => ({ ok: false, status: 422, text: async () => '{"message":"domain not verified"}' });
    await expect(new ResendEmailSender('re_key', 'a@b.co', refuse as never).send({ to: 'x@y.z', subject: 's', text: 't' })).rejects.toThrow(/422.*domain not verified/);
    await expect(new ResendEmailSender('re_key', 'a@b.co', noNetwork).send({ to: 'x@y.z', subject: 's', text: 't' })).rejects.toThrow(/not reachable/);
    expect(() => new ResendEmailSender('', 'a@b.co')).toThrow(/RESEND_API_KEY/);
    expect(() => new ResendEmailSender('k', 'not an address')).toThrow(/EMAIL_FROM/);
  });
});

