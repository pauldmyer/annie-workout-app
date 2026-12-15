import { describe, expect, test } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// The deployment artifact Vercel would run (npm run build:vercel → .vercel/output), built into a
// temp folder and started with plain Node on this machine: no Vercel, no account, no network.

const ROOT = resolve(import.meta.dirname, '../..');
const out = mkdtempSync(join(tmpdir(), 'annie-vercel-'));
execFileSync(process.execPath, [resolve(ROOT, 'scripts/vercel/output.mjs'), '--out', out, '--function-only'], { cwd: ROOT, stdio: 'pipe' });
const fn = join(out, 'functions/api.func/index.mjs');

/** Run the bundled function on a free local port with `env`; resolves with its address and its log. */
async function serve(env: Record<string, string>): Promise<{ url: string; log: () => string; stop: () => void }> {
  const child: ChildProcess = spawn(process.execPath, ['--input-type=module', '-e',
    `import h from ${JSON.stringify(fn)}; import { createServer } from 'node:http'; const s = createServer(h).listen(0, '127.0.0.1', () => console.log('PORT ' + s.address().port));`],
  { env: { PATH: process.env.PATH ?? '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout!.on('data', (d) => { log += d; });
  child.stderr!.on('data', (d) => { log += d; });
  const port = await new Promise<string>((ok, fail) => {
    const t = setTimeout(() => fail(new Error('function did not start: ' + log)), 15_000);
    const check = () => { const m = /PORT (\d+)/.exec(log); if (m) { clearTimeout(t); ok(m[1]!); } };
    child.stdout!.on('data', check);
    child.on('exit', () => fail(new Error('function exited: ' + log)));
  });
  return { url: `http://127.0.0.1:${port}`, log: () => log, stop: () => child.kill() };
}

describe('the Vercel deployment (Build Output v3)', () => {
  test('the automatic nightly backup runs once a day (Hobby allows daily crons)', () => {
    const crons = JSON.parse(readFileSync(join(out, 'config.json'), 'utf8')).crons as { path: string; schedule: string }[];
    expect(crons).toEqual([{ path: '/api/cron/backup', schedule: '17 9 * * *' }]);
  });

  test('one function for /api, the routes, and the Node runtime', () => {
    expect(existsSync(fn)).toBe(true);
    expect(JSON.parse(readFileSync(join(out, 'functions/api.func/.vc-config.json'), 'utf8'))).toMatchObject({ runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs' });
    const routes = JSON.parse(readFileSync(join(out, 'config.json'), 'utf8')).routes as { src?: string; dest?: string }[];
    const api = routes.find((r) => r.dest === '/api')!;
    for (const p of ['/api', '/api/health', '/api/publications/pub_1']) expect(new RegExp(api.src!).test(p), p).toBe(true);
    expect(new RegExp(api.src!).test('/apiary')).toBe(false);
    expect(readFileSync(fn, 'utf8')).not.toMatch(/import\.meta\.glob|virtual:art-index/);
  });

  test('security headers on every path (Dec 14 2026): no framing, no sniffing, only the app’s own scripts', () => {
    const routes = JSON.parse(readFileSync(join(out, 'config.json'), 'utf8')).routes as { src?: string; headers?: Record<string, string>; continue?: boolean }[];
    const first = routes[0]!;
    expect(first.continue).toBe(true);
    for (const p of ['/', '/index.html', '/api/health', '/assets/x.js', '/sw.js']) expect(new RegExp(first.src!).test(p), p).toBe(true);
    const h = first.headers!;
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-content-type-options']).toBe('nosniff');
    const csp = Object.fromEntries(h['content-security-policy']!.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]));
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(h['permissions-policy']).not.toContain('screen-wake-lock');
  });

  test('a trial version runs: health, then sign in with the code from the function log', async () => {
    const s = await serve({ VERCEL_ENV: 'preview', AUTH_SECRET: 'p'.repeat(40), VERCEL_URL: 'annie-abc.vercel.app', DEMO_MODE: '1' });
    try {
      const health = await (await fetch(`${s.url}/api/health`)).json();
      expect(health).toMatchObject({ ok: true, store: 'memory' });
      const asked = await fetch(`${s.url}/api/auth/code`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'maya@example.com' }) });
      expect(asked.status).toBe(200);
      await expect.poll(s.log).toMatch(/not sent\] to maya@example\.com/);
      const code = /\b(\d{6})\b/.exec(s.log().split('to maya@example.com')[1]!)![1];
      const verified = await fetch(`${s.url}/api/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'maya@example.com', code }) });
      expect(verified.status).toBe(200);
      const cookie = verified.headers.get('set-cookie')!;
      expect(cookie).toMatch(/Secure/);
      const today = await fetch(`${s.url}/api/today`, { headers: { cookie: cookie.split(';')[0]! } });
      expect(today.status).toBe(200);
      expect(today.headers.get('cache-control')).toBe('no-store');
    } finally { s.stop(); }
  });

  test('production with a setting missing answers 503 naming it (never a value)', async () => {
    const s = await serve({ VERCEL_ENV: 'production', AUTH_SECRET: 's'.repeat(40), APP_URL: 'https://workouts.example.com', TRAINER_EMAILS: 'annie@example.com' });
    try {
      const r = await fetch(`${s.url}/api/health`);
      expect(r.status).toBe(503);
      expect((await r.json()).error).toMatch(/Not configured: No database: connect the Upstash/);
      expect(s.log()).not.toContain('s'.repeat(40));
    } finally { s.stop(); }
  });
});
