import { createRequire } from 'node:module';
import { beforeAll, describe, expect, test } from 'vitest';
import { cuesFor } from './voice';

// Runs the approved, unmodified voice.js through our adapter.
beforeAll(() => {
  const require = createRequire(import.meta.url);
  (globalThis as unknown as { window: object }).window = {
    // Same bytes as public/timer/voice.js (npm run check:voice); this copy loads as CommonJS.
    TimerVoice: require('../../reference/annie-timer/dist/voice.js'),
    TimerVoiceAssets: { countdown: 'x', start: 'x', rest: 'x', time: 'x', done: 'x', 'start:Hammer Curl': 'x' },
  };
});

describe('cues (no "Time.")', () => {
  test('an interval ends straight into the next opening cue', () => {
    expect(cuesFor('intervalEnd', { kind: 'rest', name: 'Rest' })).toEqual(['rest']);
    expect(cuesFor('intervalEnd', { kind: 'work', name: 'Hammer Curl' })).toEqual(['start:Hammer Curl']);
    expect(cuesFor('intervalEnd', { kind: 'work', name: 'Plank Row' })).toEqual(['start']); // recorded fallback, never a browser voice
  });
  test('the workout ends with "You are all done."', () => {
    expect(cuesFor('done', null)).toEqual(['done']);
  });
  test('the first interval is unchanged', () => {
    expect(cuesFor('start', { kind: 'work', name: 'Hammer Curl' })).toEqual(['start:Hammer Curl']);
  });
});

describe('"That\'s halfway" goes through the approved voice queue', () => {
  test('queued behind an opening cue, never overlapping it', async () => {
    const require = createRequire(import.meta.url);
    const TimerVoice = require('../../reference/annie-timer/dist/voice.js');
    const starts: number[] = [];
    const ctx = {
      state: 'running',
      currentTime: 50,
      destination: {},
      decodeAudioData: async () => ({ duration: 1.2 }),
      createGain: () => ({ gain: { value: 0 }, connect() {}, disconnect() {} }),
      createBufferSource: () => ({ buffer: null as unknown, connect() {}, disconnect() {}, onended: null, start(at: number) { starts.push(at); }, stop() {} }),
    };
    const voice = TimerVoice.create(ctx, { 'start:Hammer Curl': btoa('a'), halfway: btoa('b') });
    expect(await voice.load()).toBe(true);
    voice.announce(['start:Hammer Curl']);
    voice.announce(['halfway']);
    expect(starts[0]).toBe(50);
    expect(starts[1]).toBeCloseTo(50 + 1.2 + 0.035); // after the cue ends, with voice.js's 35 ms gap
  });
});
