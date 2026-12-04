import { describe, expect, test } from 'vitest';
import { BANK } from './bank';
import { compile, showArtFor, snapshotOf } from './compile';
import { exampleFrom } from './templates';

const byId = new Map(BANK.map((e) => [e.id, e]));

describe('per-move picture flag', () => {
  test('move setting → exercise default → on', () => {
    const e = byId.get('goblet-squat')!;
    expect(showArtFor({}, e)).toBe(true);
    expect(showArtFor({}, { ...e, showArt: false })).toBe(false); // the bank's default, inherited
    expect(showArtFor({ showArt: true }, { ...e, showArt: false })).toBe(true); // this workout says on
    expect(showArtFor({ showArt: false }, e)).toBe(false);
    expect(showArtFor(undefined, undefined)).toBe(true);
  });

  test('compiled steps and the snapshot record it per move; the snapshot is frozen', () => {
    const w = exampleFrom('3x3')!;
    w.sections[0]!.moves[0]!.showArt = false; // Goblet Squat off in this workout
    const steps = compile(w, byId);
    expect(steps.filter((s) => s.exerciseId === 'goblet-squat').every((s) => s.showArt === false)).toBe(true);
    expect(steps.filter((s) => s.exerciseId === 'bent-over-row').every((s) => s.showArt === true)).toBe(true);
    const snap = snapshotOf(w, byId);
    expect(snap.sections[0]!.moves.map((m) => [m.exerciseId, m.showArt])).toEqual([['goblet-squat', false], ['bent-over-row', true], ['curl', true]]);
    // A later change to the draft or the bank never reaches a published snapshot.
    w.sections[0]!.moves[0]!.showArt = true;
    expect(snap.sections[0]!.moves[0]!.showArt).toBe(false);
    expect(Object.isFrozen(snap.sections[0]!.moves[0])).toBe(true);
  });

  test('Annie’s own video is frozen into the snapshot', () => {
    const w = exampleFrom('3x3')!;
    const withVideo = new Map(byId);
    withVideo.set('goblet-squat', { ...byId.get('goblet-squat')!, video: { url: 'https://x.example/v.mp4', contentType: 'video/mp4', sizeBytes: 10, uploadedAt: '2026-12-04T00:00:00.000Z' } });
    expect(snapshotOf(w, withVideo).sections[0]!.moves[0]!.video).toEqual({ url: 'https://x.example/v.mp4', contentType: 'video/mp4' });
  });
});
