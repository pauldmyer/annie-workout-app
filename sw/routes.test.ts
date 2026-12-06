import { describe, expect, test } from 'vitest';
import { CACHES, strategyFor } from './routes';

const ORIGIN = 'https://annie.example';
const SHELL = new Set(['/', '/assets/index-abc.js', '/assets/index-abc.css', '/timer/voice.js', '/timer/voice-track-time.js', '/timer/phone-audio.js', '/timer/thats-halfway.wav']);
const get = (path: string, mode = 'cors', origin = ORIGIN) => strategyFor({ url: origin + path, method: 'GET', mode, origin: ORIGIN }, SHELL);

describe('what the service worker caches', () => {
  test('signed-in data never: every /api request goes straight to the network', () => {
    for (const p of ['/api/me', '/api/today?date=2026-12-05', '/api/publications/pub_1', '/api/export', '/api/dev/files/x.mp4', '/api']) expect(get(p), p).toBe('pass');
    expect(strategyFor({ url: ORIGIN + '/api/auth/logout', method: 'POST', mode: 'cors', origin: ORIGIN }, SHELL)).toBe('pass');
  });
  test('other sites (YouTube, Annie’s videos in storage) and changes are left alone', () => {
    expect(get('/embed/x', 'no-cors', 'https://www.youtube-nocookie.com')).toBe('pass');
    expect(get('/videos/a.mp4', 'no-cors', 'https://store.public.blob.vercel-storage.com')).toBe('pass');
    expect(strategyFor({ url: ORIGIN + '/assets/index-abc.js', method: 'POST', mode: 'cors', origin: ORIGIN }, SHELL)).toBe('pass');
  });
  test('pages: newest online, installed copy offline', () => {
    expect(get('/', 'navigate')).toBe('page');
    expect(get('/?utm=x', 'navigate')).toBe('page');
  });
  test('the shell and the approved voice come from this version’s install', () => {
    for (const p of ['/timer/voice.js', '/timer/voice-track-time.js', '/timer/phone-audio.js', '/timer/thats-halfway.wav', '/assets/index-abc.js', '/assets/index-abc.css']) expect(get(p), p).toBe('shell');
  });
  test('a workout’s name clips and pictures: the workout cache', () => {
    expect(get('/timer/names/goblet-squat.wav?v=921d5f52e854')).toBe('workout');
    expect(get('/assets/art-goblet-squat-jtjVZLLi.json')).toBe('workout');
    expect(get('/timer/names/manifest.json')).toBe('fresh');
  });
  test('other built files (Studio’s bundle): kept once fetched', () => {
    expect(get('/assets/StudioApp-xyz.js')).toBe('asset');
    expect(get('/somewhere-else.txt')).toBe('pass');
  });
  test('cache names: one shell per version; the workout cache outlives versions (sign-out deletes it)', () => {
    expect(CACHES.shell('abc')).toBe('annie-shell-abc');
    expect(CACHES.workout).toBe('annie-workout');
  });
});
