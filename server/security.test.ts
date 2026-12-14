import { describe, expect, test } from 'vitest';
import { codeIn, inviteAndJoin, makeServer, signIn, TRAINER_EMAIL } from './test-kit';

// The security sweep (Dec 14 2026): limits on guessing sign-in codes, on sign-in requests from one
// network address, and on which day a client's Today can ask for.

const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

describe('guessing sign-in codes', () => {
  test('15 wrong codes in a day lock the address until tomorrow, even with fresh codes and the right one', async () => {
    const s = makeServer();
    const a = s.agent();
    let fails = 0;
    // Three rounds of a fresh code and five wrong guesses: the 5-per-code limit alone would allow this forever.
    for (let round = 0; round < 3; round++) {
      s.advance(16 * 60 * 1000); // past the 5-codes-per-15-minutes window
      expect((await a.post('/api/auth/code', { email: TRAINER_EMAIL })).status).toBe(200);
      const code = codeIn(s.outbox.last(TRAINER_EMAIL)!.text)!;
      for (let i = 0; i < 5; i++) {
        expect((await a.post('/api/auth/verify', { email: TRAINER_EMAIL, code: wrong(code) })).status).toBe(401);
        fails++;
      }
    }
    expect(fails).toBe(15);
    s.advance(16 * 60 * 1000);
    // No new code is sent, and a code sent before the lock (were there one) wouldn't be accepted either.
    const before = s.outbox.sent.length;
    expect((await a.post('/api/auth/code', { email: TRAINER_EMAIL })).status).toBe(429);
    expect(s.outbox.sent.length).toBe(before);

    // A day later it works again.
    s.advance(24 * 3600 * 1000);
    await expect(signIn(s, TRAINER_EMAIL)).resolves.toBeTruthy();
  });

  test('the lock also stops the right code once the day’s wrong guesses are used up', async () => {
    const s = makeServer({ codeFailsPerDay: 3 });
    const a = s.agent();
    await a.post('/api/auth/code', { email: TRAINER_EMAIL });
    const code = codeIn(s.outbox.last(TRAINER_EMAIL)!.text)!;
    for (let i = 0; i < 3; i++) await a.post('/api/auth/verify', { email: TRAINER_EMAIL, code: wrong(code) });
    expect((await a.post('/api/auth/verify', { email: TRAINER_EMAIL, code })).status).toBe(429);
  });

  test('changing my email: wrong codes count toward the same daily cap', async () => {
    const s = makeServer({ codeFailsPerDay: 3 });
    const trainer = await signIn(s, TRAINER_EMAIL);
    const maya = (await inviteAndJoin(s, trainer, 'Maya Chen', 'maya@example.com')).agent;
    expect((await maya.post('/api/me/email', { email: 'maya.new@example.com' })).status).toBe(200);
    const code = codeIn(s.outbox.last('maya.new@example.com')!.text)!;
    for (let i = 0; i < 3; i++) expect((await maya.post('/api/me/email/verify', { code: wrong(code) })).status).toBe(401);
    expect((await maya.post('/api/me/email/verify', { code })).status).toBe(429);
  });
});

describe('sign-in requests from one network address', () => {
  const from = (ip: string) => ({ 'x-real-ip': ip, 'content-type': 'application/json' });
  test('past the limit in 15 minutes they’re refused (others aren’t); then allowed again', async () => {
    const s = makeServer({ authRequestsPerIp: 4 });
    const a = s.agent();
    for (let i = 0; i < 4; i++) expect((await a.call('POST', '/api/auth/code', { email: `nobody${i}@example.com` }, from('203.0.113.9'))).status).toBe(200);
    expect((await a.call('POST', '/api/auth/code', { email: 'nobody9@example.com' }, from('203.0.113.9'))).status).toBe(429);
    expect((await a.call('POST', '/api/auth/verify', { email: TRAINER_EMAIL, code: '123456' }, from('203.0.113.9'))).status).toBe(429);
    expect((await a.call('POST', '/api/invites/abc/accept', { email: TRAINER_EMAIL }, from('203.0.113.9'))).status).toBe(429);
    expect((await a.call('POST', '/api/auth/code', { email: 'nobody9@example.com' }, from('198.51.100.4'))).status).toBe(200);
    s.advance(15 * 60 * 1000 + 1000);
    expect((await a.call('POST', '/api/auth/code', { email: 'nobody9@example.com' }, from('203.0.113.9'))).status).toBe(200);
  });

  test('the address is never stored as is', async () => {
    const s = makeServer();
    await s.agent().call('POST', '/api/auth/code', { email: 'x@example.com' }, from('203.0.113.77'));
    const all = JSON.stringify(s.redis.snapshot());
    expect(all).toContain('ip-rate');
    expect(all).not.toContain('203.0.113.77');
  });
});

describe('a client’s Today is today (give or take a day for time zones)', () => {
  test('asking for a far-off day shows today instead: no peeking at workouts Annie hasn’t opened yet', async () => {
    const s = makeServer();
    const trainer = await signIn(s, TRAINER_EMAIL);
    const maya = (await inviteAndJoin(s, trainer, 'Maya Chen', 'maya@example.com')).agent;
    const today = (await maya.get('/api/today')).body.date as string;
    const plus = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
    expect((await maya.get(`/api/today?date=${plus(today, 1)}`)).body.date).toBe(plus(today, 1));
    expect((await maya.get(`/api/today?date=${plus(today, -1)}`)).body.date).toBe(plus(today, -1));
    expect((await maya.get(`/api/today?date=${plus(today, 30)}`)).body.date).toBe(today);
    expect((await maya.get(`/api/today?date=${plus(today, -30)}`)).body.date).toBe(today);
    // A trainer may look at any day.
    expect((await trainer.get(`/api/today?date=${plus(today, 30)}`)).body.date).toBe(plus(today, 30));
  });
});
