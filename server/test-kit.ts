import type { Hono } from 'hono';
import { createApp } from './app';
import { devConfig, type Config } from './config';
import { MemoryRedis } from './db/memory';
import { MemoryOutbox } from './email';
import { LocalVideoStore } from './videos';
import { MemoryBackupStore, type BackupStore } from './backups';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Test helpers: an API on a memory store with a controllable clock, and a tiny cookie-keeping
// client. Sign-in always goes through the real email-code flow (dev tools are off).

export const TRAINER_EMAIL = 'annie@example.com';
/** Monday Dec 7 2026, mid-morning UTC. */
export const T0 = Date.parse('2026-12-07T15:00:00Z');

export function makeServer(overrides: Partial<Config> = {}, extra: { emailLive?: boolean; backups?: BackupStore | null } = {}) {
  let t = T0;
  const redis = new MemoryRedis(() => t);
  const outbox = new MemoryOutbox();
  // API tests start with no past card workouts unless a test asks for them.
  const config = devConfig({ devTools: false, seedPastCards: false, ...overrides });
  const videos = new LocalVideoStore(mkdtempSync(join(tmpdir(), 'annie-videos-')));
  // Automatic backups in memory, unless a test passes null (no backup storage connected).
  const backups = extra.backups === null ? undefined : (extra.backups ?? new MemoryBackupStore(() => new Date(t)));
  const app = createApp({ redis, email: outbox, now: () => new Date(t), config, videos, emailLive: extra.emailLive, backups });
  return {
    app, redis, outbox, config, videos, backups,
    now: () => new Date(t),
    advance(ms: number) { t += ms; },
    agent: () => new Agent(app),
  };
}
export type Server = ReturnType<typeof makeServer>;

export interface Res<T = any> { status: number; body: T; text: string; headers: Headers }

export class Agent {
  cookie = '';
  constructor(private app: Hono<any>) {}
  async call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res<T>> {
    const h: Record<string, string> = { ...headers };
    if (method !== 'GET' && !('content-type' in h)) h['content-type'] = 'application/json';
    if (this.cookie) h.cookie = this.cookie;
    const res = await this.app.request(path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    const m = set && /aw_session=([^;]*)/.exec(set);
    if (m) this.cookie = m[1] ? `aw_session=${m[1]}` : '';
    const text = await res.text();
    let parsed: unknown = text;
    try { parsed = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: parsed as T, text, headers: res.headers };
  }
  get<T = any>(p: string) { return this.call<T>('GET', p); }
  post<T = any>(p: string, b: unknown = {}) { return this.call<T>('POST', p, b); }
  put<T = any>(p: string, b: unknown) { return this.call<T>('PUT', p, b); }
  del<T = any>(p: string) { return this.call<T>('DELETE', p, {}); }
}

export const codeIn = (text: string) => /\b(\d{6})\b/.exec(text)?.[1];
export const inviteTokenIn = (text: string) => /#\/invite\/([A-Za-z0-9_-]+)/.exec(text)?.[1];

export async function signIn(s: Server, email: string): Promise<Agent> {
  const a = s.agent();
  const before = s.outbox.sent.length;
  await a.post('/api/auth/code', { email });
  const mail = s.outbox.sent.slice(before).find((e) => e.to === email);
  if (!mail) throw new Error(`no code emailed to ${email}`);
  const r = await a.post('/api/auth/verify', { email, code: codeIn(mail.text) });
  if (r.status !== 200) throw new Error(`sign-in failed for ${email}: ${r.status} ${r.text}`);
  return a;
}

/** Annie invites someone; they open the link, confirm their email with a code, and are in. */
export async function inviteAndJoin(s: Server, trainer: Agent, name: string, email: string) {
  const created = await trainer.post('/api/clients', { name, email });
  if (created.status !== 201) throw new Error(`invite failed: ${created.status} ${created.text}`);
  const token = inviteTokenIn(s.outbox.last(email)!.text)!;
  const a = s.agent();
  if ((await a.post(`/api/invites/${token}/accept`, { email })).status !== 200) throw new Error('accept failed');
  const r = await a.post('/api/auth/verify', { email, code: codeIn(s.outbox.last(email)!.text) });
  if (r.status !== 200) throw new Error(`join failed: ${r.status} ${r.text}`);
  return { agent: a, id: created.body.id as string, token };
}
