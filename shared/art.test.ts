import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BANK } from './bank';
import { checkArt } from './art-check';
import { dist, keyPose, poseAt, segmentAt } from './art-pose';
import { ART, artVersion, blockArtId, parseArt } from './art-registry';
import { artStatus, clientSeesArt, reviewIsStale, reviewViewsFor } from './art-review';
import { captionSpot, shapesFor, svgFor } from './art-shapes';
import type { ArtData } from './types';
import { GRID } from './art-style';

// The automated style checks (docs/art-style.md → "What the checks enforce"), for EVERY picture file.
const dir = new URL('./art/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const load = (f: string): ArtData => parseArt(JSON.parse(readFileSync(new URL(f, dir), 'utf8')));

describe('picture files', () => {
  test('the original six are still there, under their ids', () => {
    expect(files).toEqual(expect.arrayContaining(['bent-over-row.json', 'dumbbell-overhead-press.json', 'glute-bridge-hip-taps.json', 'goblet-squat.json', 'plank-row.json', 'reverse-lunge.json']));
    expect(ART.size).toBe(files.length);
  });

  test.each(files)('%s: schema, file name, and the exercise is in Annie’s bank (or it’s a named timer item)', (f) => {
    const art = load(f);
    expect(f).toBe(`${art.exerciseId}.json`);
    if (art.exerciseId.startsWith('block-')) expect(art.blockItems?.length).toBeGreaterThan(0);
    else expect(BANK.some((e) => e.id === art.exerciseId)).toBe(true);
  });

  test.each(files.filter((f) => load(f).alternate))('%s: its other choice is a picture of its own', (f) => {
    expect(files).toContain(`${load(f).alternate}.json`);
  });

  // Bone lengths (±3%), floor/bench/wall contacts, joint ranges (no backwards knees or elbows),
  // inside the grid, gear at the hand, Annie's equipment shown, and the motion in between.
  test.each(files)('%s: passes every style check', (f) => {
    expect(checkArt(load(f), BANK)).toEqual([]);
  });

  test.each(files)('%s: bones never stretch through the motion (each stays within its keyframe lengths)', (f) => {
    const art = load(f);
    const bones = (s: ReturnType<typeof keyPose>) => [dist(s.arm.root, s.arm.mid), dist(s.arm.mid, s.arm.end), dist(s.leg.root, s.leg.mid), dist(s.leg.mid, s.leg.end), dist(s.hip, s.sh)];
    const keys = art.keys.map((_, i) => bones(keyPose(art, i)));
    const lo = keys[0]!.map((_, b) => Math.min(...keys.map((k) => k[b]!)) * 0.995), hi = keys[0]!.map((_, b) => Math.max(...keys.map((k) => k[b]!)) * 1.005);
    for (let i = 0; i < 60; i++) bones(poseAt(art, i / 60)).forEach((l, b) => { expect(l).toBeGreaterThanOrEqual(lo[b]!); expect(l).toBeLessThanOrEqual(hi[b]!); });
  });

  test.each(files)('%s: draws (keyframes and in between)', (f) => {
    const art = load(f);
    expect(svgFor(art, keyPose(art, art.still))).toMatch(/^<svg/);
    expect(shapesFor(art, poseAt(art, 0.37)).length).toBeGreaterThan(10);
  });
});

describe('block items (timer pictures that aren’t exercises)', () => {
  test('each block-item name shows exactly one picture', () => {
    const names = [...ART.values()].flatMap((a) => (a.blockItems ?? []).map((n) => n.toLowerCase()));
    expect(new Set(names).size).toBe(names.length);
  });
  test('a block- picture must name its items', () => {
    const good = ART.get('goblet-squat')!;
    expect(() => parseArt({ ...good, exerciseId: 'block-run' })).toThrow(/blockItems/);
    expect(checkArt({ ...good, exerciseId: 'block-run', blockItems: ['Run'] }, BANK).join('\n')).not.toMatch(/No exercise/);
  });
  test('Run, Farmer Carry and the closing Plank show their pictures; a choice item shows none', () => {
    expect(blockArtId('Run')).toBe('block-run');
    expect(blockArtId('farmer carry')).toBe('block-farmer-carry');
    expect(blockArtId('Plank')).toBe('forearm-plank-hold');
    expect(blockArtId('Run or Farmer Carry')).toBeUndefined();
  });
  test('names match case-insensitively; Cardio and stretches have none', () => {
    expect(blockArtId('Cardio')).toBeUndefined();
    expect(blockArtId('Stretch 1')).toBeUndefined();
    expect(blockArtId(undefined)).toBeUndefined();
  });
});

describe('the checks catch broken pictures', () => {
  const good = ART.get('goblet-squat')!;
  const withKey = (i: number, patch: Partial<ArtData['keys'][number]>): ArtData => ({ ...good, keys: good.keys.map((k, j) => (j === i ? { ...k, ...patch } : k)) });
  test('a stretched shin', () => {
    expect(checkArt(withKey(0, { ft: [58, 108] }), BANK).join('\n')).toMatch(/shin .* long/);
  });
  test('a foot off the floor', () => {
    expect(checkArt(withKey(0, { ft: [58, 100], kn: [58.77, 78.01] }), BANK).join('\n')).toMatch(/ft should touch the floor/);
  });
  test('a backwards knee', () => {
    const k = good.keys[1]!; // bottom of the squat: mirror the knee to the other side of the hip–ankle line
    const mid: [number, number] = [(k.hip[0] + k.ft[0]) / 2, (k.hip[1] + k.ft[1]) / 2];
    const back: [number, number] = [2 * mid[0] - k.kn[0], 2 * mid[1] - k.kn[1]];
    expect(checkArt(withKey(1, { kn: back }), BANK).join('\n')).toMatch(/knee \(kn\) bends backwards/);
  });
  test('outside the grid', () => {
    const shifted: ArtData = { ...good, keys: good.keys.map((k) => ({ ...k, ...Object.fromEntries(Object.entries(k).filter(([, v]) => Array.isArray(v)).map(([n, v]) => [n, [(v as number[])[0]! + 60, (v as number[])[1]!]])) })) };
    expect(checkArt(shifted, BANK).join('\n')).toMatch(/outside the 120 × 112 grid/);
  });
  test('equipment Annie lists but the picture leaves out', () => {
    expect(checkArt({ ...good, gear: [] }, BANK).join('\n')).toMatch(/Annie lists Dumbbells/);
  });
  test('a dumbbell flipped end for end between keyframes (it would spin in the hand)', () => {
    const curl = ART.get('hammer-curl')!;
    expect(checkArt(curl, BANK)).toEqual([]);
    const flipped: ArtData = { ...curl, gear: curl.gear.map((g) => ({ ...g, angle: (g.angle as number[]).map((a, i) => (i === 0 ? a : a <= 0 ? a + 180 : a - 180)) })) };
    expect(checkArt(flipped, BANK).join('\n')).toMatch(/turns 1\d\d° in the hand/);
  });
  test('toes curled past pointed (Leg Raises as first drawn: "ankles are not hinging correctly")', () => {
    const lr = ART.get('leg-raises')!;
    expect(checkArt(lr, BANK)).toEqual([]);
    const bad: ArtData = { ...lr, keys: lr.keys.map((k, i) => (i === 1 ? { ...k, to: [65.49, 53.58] as [number, number] } : k)) };
    expect(checkArt(bad, BANK).join('\n')).toMatch(/ankle \(ft\) bends 4\d° past pointed toes/);
  });
  test('an exercise that isn’t in the bank', () => {
    expect(checkArt({ ...good, exerciseId: 'not-a-move' }, BANK)[0]).toMatch(/No exercise "not-a-move"/);
  });
});

describe('motion', () => {
  const lunge = ART.get('reverse-lunge')!;
  test('a planted foot stays exactly where it is', () => {
    for (let i = 0; i < 40; i++) expect(dist(poseAt(lunge, i / 40).leg2.end, lunge.keys[0]!.ft2!)).toBeLessThan(0.01);
  });
  test('pingpong with a pass-through keyframe: stand → step → lunge → step → stand, pausing only at stand and lunge', () => {
    expect(segmentAt(lunge, 0)).toMatchObject({ a: 0, b: 1, f: 0 });
    expect(segmentAt(lunge, 0.5)).toMatchObject({ a: 2, f: 0 });
    // Eased: it lingers near the stops and moves fastest through the step.
    expect(segmentAt(lunge, 0.05).f).toBeLessThan(0.05);
  });
  test('a hold (one keyframe) breathes, with the hands and feet still', () => {
    const hold: ArtData = { ...ART.get('plank-row')!, keys: [ART.get('plank-row')!.keys[0]!], still: 0, gear: ART.get('plank-row')!.gear.map((g) => ({ ...g, angle: undefined })) };
    const a = poseAt(hold, 0), b = poseAt(hold, 0.5);
    expect(dist(a.sh, b.sh)).toBeGreaterThan(0.3);
    expect(dist(a.arm.end, b.arm.end)).toBeLessThan(0.01);
    expect(checkArt(hold, BANK)).toEqual([]);
  });
});

describe('Annie’s review and who sees a picture', () => {
  const v = artVersion(ART.get('goblet-squat')!);
  test('statuses follow the picture’s version: a redraw makes it pending again', () => {
    expect(artStatus(undefined, v)).toBe('pending');
    expect(artStatus({ status: 'mine', v }, v)).toBe('approved');
    expect(artStatus({ status: 'change', v }, v)).toBe('changes-requested');
    expect(artStatus({ status: 'change', v: 'older' }, v)).toBe('pending');
    expect(reviewIsStale({ status: 'change', v: 'older' }, v)).toBe(true);
    expect(artStatus({ status: 'mine' }, v)).toBe('pending'); // reviewed before versions existed (the old drawings)
    expect(artStatus({ status: 'pending', v }, v)).toBe('pending'); // a note without a decision
  });
  test('the version ignores the wording, not the drawing', () => {
    const a = ART.get('goblet-squat')!;
    expect(artVersion({ ...a, note: 'different words', reviewNotes: 'x' })).toBe(v);
    expect(artVersion({ ...a, tempo: 3 })).not.toBe(v);
  });
  test('default: clients see everything except "Needs a change"; approved-only is the stricter option', () => {
    expect(['pending', 'approved', 'changes-requested'].map((s) => clientSeesArt(s as never, 'all-except-changes-requested'))).toEqual([true, true, false]);
    expect(['pending', 'approved', 'changes-requested'].map((s) => clientSeesArt(s as never, 'approved-only'))).toEqual([false, true, false]);
  });
  test('only the reviews of the moves asked about are sent', () => {
    const bank = BANK.map((e) => (e.id === 'goblet-squat' || e.id === 'curl' ? { ...e, artReview: { status: 'change' as const, at: '2026-12-04T00:00:00.000Z', v, note: 'Annie’s private note' } } : e));
    expect(reviewViewsFor(bank, ['goblet-squat', 'bent-over-row'])).toEqual({ 'goblet-squat': { status: 'change', v } });
  });
});

describe('captions', () => {
  test('every caption has a clear spot and stays inside the frame', () => {
    for (const art of ART.values()) {
      if (!art.caption) continue;
      const s = captionSpot(art), w = art.caption.length * 3.4 + 2;
      const [a, b] = s.mid ? [s.x - w / 2, s.x + w / 2] : s.end ? [s.x - w, s.x] : [s.x, s.x + w];
      expect(s.clear, art.exerciseId).toBe(true);
      expect(a, art.exerciseId).toBeGreaterThanOrEqual(0);
      expect(b, art.exerciseId).toBeLessThanOrEqual(GRID.w);
    }
  });
  test('sit centered above the figure when it never gets in the way (Luke, Dec 7 2026)', () => {
    const art = ART.get('kettlebell-high-pull')!;
    const spot = captionSpot(art);
    expect(spot).toMatchObject({ mid: true, clear: true, y: 9 });
    const xs = Array.from({ length: 24 }, (_, i) => poseAt(art, i / 24)).flatMap((p) => [p.hd[0], p.hip[0], p.arm.end[0], p.leg.end[0]]);
    expect(Math.abs(spot.x - (Math.min(...xs) + Math.max(...xs)) / 2)).toBeLessThan(8);
    expect(svgFor(art, keyPose(art, 0))).toContain('text-anchor="middle"');
  });
  test('fall back to a clear corner when the figure reaches the top center (Arnold Press, arms overhead)', () => {
    expect(captionSpot(ART.get('arnold-press')!)).toMatchObject({ mid: false, clear: true });
  });
  test('are left out of small pictures and cropped thumbnails, where they would be a speck (Dec 7 2026)', () => {
    const art = ART.get('arnold-press')!;
    const texts = (shapes: ReturnType<typeof shapesFor>) => shapes.filter((s) => s.k === 'text').length;
    expect(texts(shapesFor(art, keyPose(art, 0)))).toBe(1);
    expect(texts(shapesFor(art, keyPose(art, 0), true))).toBe(0);
    expect(texts(shapesFor(art, keyPose(art, 0), false, false))).toBe(0);
  });
});
