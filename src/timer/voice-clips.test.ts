import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';
import { BANK } from '../../shared/bank';
import { BUILTIN_CLIPS, clipIdsFor, LEAD_IN_ID, LEAD_IN_KEY, withBuiltins, workoutAssets, type ClipManifest } from './voice-clips';

// Clips are found by exercise id, so renaming an exercise never silences it. Checked through the
// approved, unmodified voice.js (same bytes as public/timer/voice.js; this copy loads as CommonJS).
const require = createRequire(import.meta.url);
const TimerVoice = require('../../reference/annie-timer/dist/voice.js') as { cuesFor: (e: string, s: unknown, a: Record<string, string>) => string[] };
const BASE = { countdown: 'C', start: 'S', rest: 'R', time: 'T', done: 'D', 'start:Narrow Squat': 'NS', 'start:Hammer Curl': 'HC', 'start:Overhead Tricep Extensions': 'OTE' };
const opening = (step: { kind: string; name: string; exerciseId?: string }, manifest: ClipManifest, files: Record<string, string> = {}) => {
  const assets = workoutAssets(BASE, [step], manifest, files);
  const [key] = TimerVoice.cuesFor('start', step, assets);
  return key ? assets[key] : undefined;
};
const name = (id: string) => BANK.find((e) => e.id === id)!.name;

describe('named clips survive renames', () => {
  test('"Overhead Triceps Extension" (renamed) still plays the approved "Start overhead triceps extensions."', () => {
    expect(name('overhead-tricep-extensions')).toBe('Overhead Triceps Extension');
    expect(opening({ kind: 'work', name: 'Overhead Triceps Extension', exerciseId: 'overhead-tricep-extensions' }, withBuiltins(null))).toBe('OTE');
  });
  test('the other two original clips work the same way, by id', () => {
    expect(opening({ kind: 'work', name: name('narrow-squat'), exerciseId: 'narrow-squat' }, withBuiltins(null))).toBe('NS');
    expect(opening({ kind: 'work', name: name('hammer-curl'), exerciseId: 'hammer-curl' }, withBuiltins(null))).toBe('HC');
  });
  test('a rendered file clip is used by id, and block items by name', () => {
    const m = withBuiltins({ clips: { 'goblet-squat': { phrase: 'Start goblet squat.', file: 'goblet-squat.wav' }, 'block-cardio': { phrase: 'Start cardio.', file: 'block-cardio.wav', names: ['Cardio'] } } });
    const files = { 'goblet-squat': 'GS', 'block-cardio': 'CA' };
    expect(opening({ kind: 'work', name: 'Goblet Squat', exerciseId: 'goblet-squat' }, m, files)).toBe('GS');
    expect(opening({ kind: 'work', name: 'Cardio' }, m, files)).toBe('CA');
  });
  test('no clip → the recorded generic "Start.", never silence', () => {
    expect(opening({ kind: 'work', name: 'Something New', exerciseId: 'not-recorded' }, withBuiltins(null))).toBe('S');
    // A manifest entry whose file didn't load falls back the same way.
    const m = withBuiltins({ clips: { 'goblet-squat': { phrase: 'Start goblet squat.', file: 'goblet-squat.wav' } } });
    expect(opening({ kind: 'work', name: 'Goblet Squat', exerciseId: 'goblet-squat' }, m, {})).toBe('S');
  });
  test('a rendered manifest can never replace the three approved clips', () => {
    const m = withBuiltins({ clips: { 'narrow-squat': { phrase: 'Start narrow squat.', file: 'narrow-squat.wav' } } });
    expect(m.clips['narrow-squat']).toEqual(BUILTIN_CLIPS['narrow-squat']);
  });
  test('only the clips this workout uses are loaded, plus the lead-in', () => {
    const m = withBuiltins({ clips: { a: { phrase: 'Start a.', file: 'a.wav' }, b: { phrase: 'Start b.', file: 'b.wav' }, [LEAD_IN_ID]: { phrase: 'Starting in.', file: 'lead.wav' } } });
    expect(clipIdsFor([{ kind: 'work', name: 'A', exerciseId: 'a' }, { kind: 'rest', name: 'Rest' }], m).sort()).toEqual(['a', LEAD_IN_ID].sort());
    expect(workoutAssets(BASE, [], m, { [LEAD_IN_ID]: 'L' })[LEAD_IN_KEY]).toBe('L');
  });
});
