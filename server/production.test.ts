import { describe, expect, test, vi } from 'vitest';
import { fakeUpstash } from './db/fake-upstash';
import { MemoryRedis } from './db/memory';
import { UpstashRedis } from './db/upstash';
import { ConsoleEmailSender, ResendEmailSender } from './email';
import { backupsEnv, deployedApp, depsFromEnv } from './production';
import { BlobBackupStore } from './backups';
import { BlobVideoStore } from './videos';
import { inviteTokenIn, makeServer, signIn, TRAINER_EMAIL } from './test-kit';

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

describe('the nightly backups store (private, prefix BACKUPS)', () => {
  test('found under whichever name Vercel gives it; never the video store’s BLOB_* settings', () => {
    expect(backupsEnv({ BLOB_READ_WRITE_TOKEN: 'v', BLOB_STORE_ID: 'store_videos' })).toBeNull();
    expect(backupsEnv({ BACKUPS_STORE_ID: 'store_b' })).toEqual({ token: undefined, storeId: 'store_b' });
    expect(backupsEnv({ BACKUPS_BLOB_STORE_ID: 'store_b' })).toEqual({ token: undefined, storeId: 'store_b' });
    expect(backupsEnv({ BACKUPS_READ_WRITE_TOKEN: 'vercel_blob_rw_b', BLOB_STORE_ID: 'store_videos' })).toEqual({ token: 'vercel_blob_rw_b', storeId: undefined });
    expect(backupsEnv({ BACKUPS_STORE_ID: '' })).toBeNull();
  });
  test('production uses it when connected, and runs without it', () => {
    const on = depsFromEnv({ ...PROD, BACKUPS_STORE_ID: 'store_b' }, { fetch: noNetwork, resendFetch: noNetwork }).deps;
    expect(on.backups).toBeInstanceOf(BlobBackupStore);
    const off = depsFromEnv(PROD, { fetch: noNetwork, resendFetch: noNetwork }).deps;
    expect(off.backups).toBeUndefined();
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


// Trial versions show the sign-in code on screen (no email leaves them). Production never can.
describe('sign-in codes on screen: trial versions with DEMO_MODE=1 only', () => {
  const PREVIEW_DEMO = { VERCEL_ENV: 'preview', AUTH_SECRET: SECRET, VERCEL_URL: 'annie-abc.vercel.app', DEMO_MODE: '1' };
  const post = (app: Pick<ReturnType<typeof deployedApp>, 'fetch'>, path: string, body: unknown, cookie = '') =>
    app.fetch(new Request(`https://annie-abc.vercel.app${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }));
  const quiet = () => vi.spyOn(console, 'log').mockImplementation(() => {});

  test('a trial version answers with the code, and it signs Maya in', async () => {
    const spy = quiet();
    try {
      const app = deployedApp(PREVIEW_DEMO);
      const sent = (await (await post(app, '/api/auth/code', { email: 'maya@example.com' })).json()) as { testCode?: string };
      expect(sent.testCode).toMatch(/^\d{6}$/);
      expect((await post(app, '/api/auth/verify', { email: 'maya@example.com', code: sent.testCode })).status).toBe(200);
    } finally { spy.mockRestore(); }
  });

  test('only in a trial version with DEMO_MODE=1, never in production, without it, or on a laptop', () => {
    expect(depsFromEnv(PREVIEW_DEMO).deps.config.showCodeOnScreen).toBe(true);
    expect(depsFromEnv({ VERCEL_ENV: 'preview', AUTH_SECRET: SECRET }).deps.config.showCodeOnScreen).toBe(false);
    expect(depsFromEnv({ ...PROD }, { fetch: noNetwork, resendFetch: noNetwork }).deps.config.showCodeOnScreen).toBe(false);
    expect(depsFromEnv({ VERCEL_ENV: 'development', DEMO_MODE: '1' }).deps.config.showCodeOnScreen).toBe(false);
    // Production can't be switched on by accident: DEMO_MODE stops it from starting at all,
    // whether Vercel says production or only NODE_ENV does.
    expect(() => depsFromEnv({ ...PROD, DEMO_MODE: '1' }, { fetch: noNetwork, resendFetch: noNetwork })).toThrow(/DEMO_MODE/);
    expect(() => depsFromEnv({ ...without('VERCEL_ENV' as keyof typeof PROD), NODE_ENV: 'production', DEMO_MODE: '1' }, { fetch: noNetwork, resendFetch: noNetwork })).toThrow(/DEMO_MODE/);
  });

  test('production never answers with the code, even for an example.com address', async () => {
    const fake = fakeUpstash('tok');
    const emails: string[] = [];
    const resendFetch = (async (_url: string, init: { body: string }) => { emails.push(init.body); return { ok: true, status: 200, text: async () => '' }; }) as never;
    const app = deployedApp({ ...PROD }, { fetch: fake.fetchFn, resendFetch });
    const r = await post(app, '/api/auth/code', { email: 'annie@example.com' });
    expect(r.status).toBe(200);
    expect(emails).toHaveLength(1); // the code went by email (to the fake Resend)
    expect(await r.json()).toEqual({ ok: true });
  });

  test('a real person’s address never gets its code on screen, even on a trial version (joining by invite too)', async () => {
    const s = makeServer({ showCodeOnScreen: true });
    const annie = await signIn(s, TRAINER_EMAIL);
    const created = await annie.post('/api/clients', { name: 'Real Person', email: 'someone@gmail.com' });
    const token = inviteTokenIn(s.outbox.last('someone@gmail.com')!.text)!;
    const accepted = await s.agent().post(`/api/invites/${token}/accept`, { email: 'someone@gmail.com' });
    expect(created.status).toBe(201);
    expect(accepted.body).toEqual({ ok: true });
    // An example.com invite on the same trial version does show it.
    await annie.post('/api/clients', { name: 'Test Person', email: 'test@example.com' });
    const t2 = inviteTokenIn(s.outbox.last('test@example.com')!.text)!;
    expect((await s.agent().post(`/api/invites/${t2}/accept`, { email: 'test@example.com' })).body.testCode).toMatch(/^\d{6}$/);
  });

  // The known limit of a trial version without a database (memory store): each running copy of the
  // function keeps its own memory. A code (or a session) made by one copy is unknown to another, so
  // if Vercel sends the next request to a second copy, the code "didn't work" or the person looks
  // signed out. One copy usually answers a quiet trial version, which is why it worked on Luke's
  // iPhone. The fix is a database for Preview (docs/ACCOUNTS.md → Trial-version data).
  test('memory store: a code from one running copy does not work on another (why trial versions want a database)', async () => {
    const spy = quiet();
    try {
      const [a, b] = [deployedApp(PREVIEW_DEMO), deployedApp(PREVIEW_DEMO)];
      const { testCode } = (await (await post(a, '/api/auth/code', { email: 'maya@example.com' })).json()) as { testCode: string };
      expect((await post(b, '/api/auth/verify', { email: 'maya@example.com', code: testCode })).status).toBe(401);
      const ok = await post(a, '/api/auth/verify', { email: 'maya@example.com', code: testCode });
      const cookie = ok.headers.get('set-cookie')!.split(';')[0]!;
      const today = (app: typeof a) => app.fetch(new Request('https://annie-abc.vercel.app/api/today', { headers: { cookie } }));
      expect((await today(a)).status).toBe(200);
      expect((await today(b)).status).toBe(401);
    } finally { spy.mockRestore(); }
  });

  test('with a shared database, a code from one copy works on another', async () => {
    const spy = quiet();
    try {
      const fake = fakeUpstash('tok');
      const env = { ...PREVIEW_DEMO, ...UP };
      const [a, b] = [deployedApp(env, { fetch: fake.fetchFn }), deployedApp(env, { fetch: fake.fetchFn })];
      const { testCode } = (await (await post(a, '/api/auth/code', { email: 'maya@example.com' })).json()) as { testCode: string };
      expect((await post(b, '/api/auth/verify', { email: 'maya@example.com', code: testCode })).status).toBe(200);
    } finally { spy.mockRestore(); }
  });
});

describe('a trial version never runs on the live app’s database (Dec 14 2026, security sweep)', () => {
  const PREVIEW_DEMO = { VERCEL_ENV: 'preview', AUTH_SECRET: SECRET, VERCEL_URL: 'annie-abc.vercel.app', DEMO_MODE: '1' };
  const post = (app: Pick<ReturnType<typeof deployedApp>, 'fetch'>, path: string, body: unknown, cookie = '') =>
    app.fetch(new Request(`https://annie-abc.vercel.app${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }));
  const quiet = () => vi.spyOn(console, 'log').mockImplementation(() => {});
  test('a database the live app has used is refused by a trial version, with no data read or written', async () => {
    const spy = quiet();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fake = fakeUpstash('tok');
      const prod = deployedApp(PROD, { fetch: fake.fetchFn, resendFetch: noNetwork });
      expect((await prod.fetch(new Request('https://workouts.example.com/api/health'))).status).toBe(200);
      const trial = deployedApp({ ...PREVIEW_DEMO, ...UP }, { fetch: fake.fetchFn });
      const r = await trial.fetch(new Request('https://annie-abc.vercel.app/api/health'));
      expect(r.status).toBe(503);
      expect((await post(trial, '/api/auth/code', { email: 'maya@example.com' })).status).toBe(503);
      // The demo people were never added to the live data.
      expect((await post(prod, '/api/auth/code', { email: 'maya@example.com' })).status).toBe(200);
      expect(JSON.stringify(await (await post(prod, '/api/auth/code', { email: 'maya@example.com' })).json())).not.toContain('testCode');
      expect(err.mock.calls.flat().join(' ')).toContain('belongs to the live app');
    } finally { spy.mockRestore(); err.mockRestore(); }
  });

  test('the live app claims its database even if a trial version used it first; a trial version on its own database is fine', async () => {
    const spy = quiet();
    try {
      const fake = fakeUpstash('tok');
      const trial = deployedApp({ ...PREVIEW_DEMO, ...UP }, { fetch: fake.fetchFn });
      expect((await trial.fetch(new Request('https://annie-abc.vercel.app/api/health'))).status).toBe(200);
      const prod = deployedApp(PROD, { fetch: fake.fetchFn, resendFetch: noNetwork });
      expect((await prod.fetch(new Request('https://workouts.example.com/api/health'))).status).toBe(200);
      const again = deployedApp({ ...PREVIEW_DEMO, ...UP }, { fetch: fake.fetchFn });
      expect((await again.fetch(new Request('https://annie-abc.vercel.app/api/health'))).status).toBe(503);
    } finally { spy.mockRestore(); }
  });
});
