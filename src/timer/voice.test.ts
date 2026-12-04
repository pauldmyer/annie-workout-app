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
