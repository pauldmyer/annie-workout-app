import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';
import { BANK } from '../../shared/bank';
import { BUILTIN_CLIPS, clipIdsFor, clipUrl, joinClips, LEAD_IN_ID, LEAD_IN_KEY, LEAD_IN_WARMUP_ID, LEAD_IN_WARMUP_KEY, withBuiltins, workoutAssets, type ClipManifest } from './voice-clips';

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

// ── The real manifest (public/timer/names) and the real bank ──
import { readFileSync } from 'node:fs';
import { compile } from '../../shared/compile';
import { blankFrom, CIRCUITS, exampleFrom } from '../../shared/templates';
import type { Workout } from '../../shared/types';
import { createTimer } from './engine';

const MANIFEST = withBuiltins(JSON.parse(readFileSync(new URL('../../public/timer/names/manifest.json', import.meta.url), 'utf8')) as ClipManifest);
const FILES = Object.fromEntries(Object.entries(MANIFEST.clips).filter(([, c]) => c.file).map(([id]) => [id, `audio:${id}`]));
const byId = new Map(BANK.map((e) => [e.id, e]));

/**
 * Moves added to the bank before their clip could be rendered say the recorded "Start." until it is
 * (tools/render-names.py, then a listen on Voice check). List them here meanwhile; the test below
 * insists each one is removed once its clip is in the manifest. None now (the warm-up's three: Dec 8 2026).
 */
const CLIP_PENDING: string[] = [];

describe('every exercise says its name', () => {
  test('every bank exercise has a recorded "Start <name>." clip (except those still to render)', () => {
    const missing = BANK.filter((e) => !MANIFEST.clips[e.id]).map((e) => e.id);
    expect(missing).toEqual(CLIP_PENDING);
  });
  test('a workout that opens with its warm-up loads "Starting warm-up in ten seconds."; others don\'t', () => {
    expect(MANIFEST.clips[LEAD_IN_WARMUP_ID]?.phrase).toBe('Starting warm-up in ten seconds.');
    const warm = [{ kind: 'work', name: 'High Knees', exerciseId: 'high-knees', warmup: true }];
    expect(clipIdsFor(warm, MANIFEST)).toContain(LEAD_IN_WARMUP_ID);
    expect(workoutAssets(BASE, warm, MANIFEST, FILES)[LEAD_IN_WARMUP_KEY]).toBe(`audio:${LEAD_IN_WARMUP_ID}`);
    const plain = [{ kind: 'work', name: 'High Knees', exerciseId: 'high-knees' }];
    expect(clipIdsFor(plain, MANIFEST)).not.toContain(LEAD_IN_WARMUP_ID);
    expect(workoutAssets(BASE, plain, MANIFEST, FILES)[LEAD_IN_WARMUP_KEY]).toBeUndefined();
  });
  test('block items and the lead-in have clips; rests keep the approved "Rest."', () => {
    for (const name of ['Cardio', 'Run or Farmer Carry', 'Plank', 'Run']) expect(clipIdsFor([{ kind: 'work', name }], MANIFEST), name).not.toEqual([LEAD_IN_ID]);
    expect(MANIFEST.clips[LEAD_IN_ID]?.phrase).toBe('Starting in ten seconds.');
    expect(TimerVoice.cuesFor('intervalEnd', { kind: 'rest', name: 'Break' }, workoutAssets(BASE, [], MANIFEST, FILES))).toEqual(['time', 'rest']);
  });

  const filled = (w: Workout) => { let n = 0; for (const s of w.sections) if (!s.moves.length) s.moves = Array.from({ length: s.slots ?? 3 }, () => ({ id: `m${n}`, exerciseId: BANK[n++ % BANK.length]!.id })); return w; };
  const workouts: [string, Workout][] = [
    ['4x2', filled(blankFrom('4x2'))], ['3x3', filled(blankFrom('3x3'))], ['Friday Circuit', filled(blankFrom('friday'))],
    ['4x2 example', exampleFrom('4x2')!], ['3x3 example', exampleFrom('3x3')!], ['Friday example', exampleFrom('friday')!], ...CIRCUITS.map((c) => [c.title, c.build()] as [string, Workout]),
  ];

  test.each(workouts)('%s: every work interval opens with its own name (first, after a rest, after a block, every station and round, after Skip)', (_, w) => {
    const steps = compile(w, byId);
    const assets = workoutAssets(BASE, steps, MANIFEST, FILES);
    // Walk the timer through the whole workout, as the app does, checking every opening cue.
    let t = 0;
    const m = createTimer(steps, () => t, 3);
    m.start();
    const opening = (s: typeof steps[number]) => TimerVoice.cuesFor('intervalEnd', s, assets).filter((k) => k !== 'time')[0];
    expect(TimerVoice.cuesFor('start', steps[0], assets)).toEqual([`start:${steps[0]!.name}`]); // the first exercise
    for (let i = 1; i < steps.length; i++) {
      t += steps[i - 1]!.seconds * 1000;
      expect(m.tick()).toBe('intervalEnd');
      const s = m.view().current!;
      const key = opening(s);
      if (s.exerciseId && CLIP_PENDING.includes(s.exerciseId)) {
        expect(key, s.name).toBe('start'); // the recorded "Start.", never silence
      } else if (s.kind === 'work' && !/^Stretch \d+$/.test(s.name)) {
        expect(key, `${s.name} (${s.sectionName}, round ${s.round})`).toBe(`start:${s.name}`);
        expect(assets[key!]).toMatch(/^audio:|^OTE$|^NS$|^HC$/);
        // After Skip the same step opens the same way.
        expect(TimerVoice.cuesFor('start', s, assets)).toEqual([`start:${s.name}`]);
      }
    }
  });
});

describe('clip addresses', () => {
  test('carry the clip’s own hash, so a re-rendered clip gets a new address (safe to cache forever)', () => {
    expect(clipUrl({ phrase: 'Start goblet squat.', file: 'goblet-squat.wav', sha256: '921d5f52e85477b4226e72f870dbfdc8' })).toBe('/timer/names/goblet-squat.wav?v=921d5f52e854');
    expect(clipUrl({ phrase: 'x', file: 'a.wav' })).toBe('/timer/names/a.wav');
    expect(clipUrl({ phrase: 'Start narrow squats.', builtin: 'start:Narrow Squat' })).toBeUndefined();
    for (const [id, c] of Object.entries(MANIFEST.clips)) if (c.file) expect(clipUrl(c), id).toMatch(/\?v=[0-9a-f]{12}$/);
  });
});

describe('"or" moves: "Start bike." then "Or run."', () => {
  const wav = (id: string) => readFileSync(new URL(`../../public/timer/names/${id}.wav`, import.meta.url)).toString('base64');
  const bytes = (b64: string) => Buffer.from(b64, 'base64');
  const dataOf = (b: Buffer) => b.subarray(b.indexOf('data') + 8);
  test('the two clips are joined as they are, with a short pause, as one 24 kHz WAV', () => {
    const [a, b] = [bytes(wav('bike')), bytes(wav('or-run'))];
    const joined = bytes(joinClips(wav('bike'), wav('or-run'))!);
    expect(joined.subarray(0, 4).toString()).toBe('RIFF');
    const d = dataOf(joined), gap = Math.round(24000 * 0.18) * 2;
    expect(d.length).toBe(dataOf(a).length + gap + dataOf(b).length);
    expect(d.subarray(0, dataOf(a).length).equals(dataOf(a))).toBe(true); // Annie's samples, untouched
    expect(d.subarray(d.length - dataOf(b).length).equals(dataOf(b))).toBe(true);
    expect(d.subarray(dataOf(a).length, dataOf(a).length + gap).every((x) => x === 0)).toBe(true);
  });
  test('a step with an "or" choice opens with the joined clip; without its second clip, just the first', () => {
    const files = { bike: wav('bike'), 'or-run': wav('or-run') };
    const step = { kind: 'work', name: 'Bike or Run', exerciseId: 'bike', orExerciseId: 'run' };
    expect(clipIdsFor([step], MANIFEST)).toEqual(expect.arrayContaining(['bike', 'or-run']));
    expect(opening(step, MANIFEST, files)).toBe(joinClips(files.bike, files['or-run']));
    expect(opening(step, MANIFEST, { bike: files.bike })).toBe(files.bike);
  });
  test('every move has its "Or <name>." clip', () => {
    for (const e of BANK) expect(MANIFEST.clips[`or-${e.id}`]?.phrase, e.id).toMatch(/^Or .+\.$/);
  });
  test('not plain 16-bit PCM WAVs: no join (the caller keeps the first clip)', () => {
    expect(joinClips(btoa('not audio'), wav('or-run'))).toBeUndefined();
  });
});
