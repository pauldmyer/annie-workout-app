import { describe, expect, it } from 'vitest';
import { BANK } from '../../shared/bank';
import { gearOf, upNextLine, visualFor } from './up-next';
import type { RunStep } from '../timer/run-steps';

const step = (p: Partial<RunStep>): RunStep => ({ kind: 'work', name: 'X', cue: '', seconds: 45, section: 0, sectionName: 'Set 1', round: 1, rounds: 2, ...p });
const gear = (eq: Record<string, { equipment?: string[]; equipmentEither?: boolean }>) => (id?: string) => (id ? eq[id] : undefined);

describe('the line over the next move during a rest', () => {
  const g = gear({
    curl: { equipment: ['Dumbbells'] },
    swing: { equipment: ['Kettlebell', 'Dumbbells'], equipmentEither: true },
    deadbug: { equipment: ['Bodyweight', 'Dumbbells'], equipmentEither: true },
    jumps: { equipment: ['Bodyweight'] },
    pushup: { equipment: ['Bodyweight', 'Mat'] },
    split: { equipment: ['Dumbbells', 'Bench'] },
  });
  it('says "grab your weights" only when the move needs them', () => {
    expect(upNextLine(step({ exerciseId: 'curl' }), g)).toBe('Up next — grab your weights');
    expect(upNextLine(step({ exerciseId: 'split' }), g)).toBe('Up next — grab your weights');
    expect(upNextLine(step({ exerciseId: 'swing' }), g)).toBe('Up next — grab your weights'); // kettlebell or dumbbell: still weights
    expect(upNextLine(step({ exerciseId: 'deadbug' }), g)).toBe('Up next — weights optional');
    expect(upNextLine(step({ exerciseId: 'jumps' }), g)).toBe('Up next — no weights needed');
    expect(upNextLine(step({ exerciseId: 'pushup' }), g)).toBe('Up next — no weights needed');
  });
  it('fits the between-sets items, the plank and the stretches', () => {
    const b = (name: string) => upNextLine(step({ name, block: 'Between sets' }), g);
    expect(b('Cardio')).toBe('Up next — get your heart rate up');
    expect(b('Run or Farmer Carry')).toBe('Up next — run, or grab heavy dumbbells');
    expect(b('Run')).toBe('Up next — get ready to run');
    expect(b('Plank')).toBe('Up next — get on the floor');
    expect(b('Child’s Pose')).toBe('Up next — time to stretch');
    expect(b('Standing Quad Stretch')).toBe('Up next — time to stretch');
    expect(b('Stretch 3')).toBe('Up next — time to stretch');
  });
  it('a workout sent before Dec 8 (no equipment in it) says just "Up next"', () => {
    expect(upNextLine(step({ exerciseId: 'curl' }), () => undefined)).toBe('Up next');
    expect(upNextLine(undefined, g)).toBe('Up next');
  });
  it('reads the equipment frozen in the snapshot', () => {
    const lookup = gearOf({ sections: [{ name: 'S', kind: 'circuit', rounds: 2, moves: [{ name: 'Curl', cue: '', focus: '', exerciseId: 'curl', equipment: ['Dumbbells'] }] }] });
    expect(lookup('curl')?.equipment).toEqual(['Dumbbells']);
    expect(lookup('nope')).toBeUndefined();
  });
  it('every move in the bank gets a line that matches its equipment', () => {
    for (const e of BANK) {
      const line = upNextLine(step({ exerciseId: e.id }), gear({ [e.id]: { equipment: e.equipment, equipmentEither: e.equipmentEither } }));
      const weights = e.equipment.some((x) => x === 'Dumbbells' || x === 'Kettlebell');
      if (!weights) expect(line, e.name).toBe('Up next — no weights needed');
      else expect(line, e.name).not.toBe('Up next — no weights needed');
    }
  });
});

describe('the timer picture', () => {
  const ok = (id?: string) => !!id && ['curl', 'block-run', 'block-farmer-carry'].includes(id);
  const blockArt = (n?: string) => ({ run: 'block-run', 'farmer carry': 'block-farmer-carry' } as Record<string, string>)[(n ?? '').toLowerCase()];
  it('a move shows its own picture; Cardio a beating heart; "Run or Farmer Carry" both', () => {
    expect(visualFor(step({ exerciseId: 'curl' }), ok, blockArt)).toEqual({ kind: 'pose', id: 'curl' });
    expect(visualFor(step({ name: 'Cardio', block: 'Between sets' }), ok, blockArt)).toEqual({ kind: 'heart' });
    expect(visualFor(step({ name: 'Run or Farmer Carry', block: 'Between sets' }), ok, blockArt)).toEqual({ kind: 'pair', ids: ['block-run', 'block-farmer-carry'] });
    expect(visualFor(step({ name: 'Run', block: 'Between rounds' }), ok, blockArt)).toEqual({ kind: 'pose', id: 'block-run' });
  });
  it('only pictures that may show; one of the pair if only one may', () => {
    const onlyRun = (id?: string) => id === 'block-run';
    expect(visualFor(step({ name: 'Run or Farmer Carry', block: 'Between sets' }), onlyRun, blockArt)).toEqual({ kind: 'pose', id: 'block-run' });
    expect(visualFor(step({ exerciseId: 'other' }), ok, blockArt)).toBeUndefined();
    // "Bike or Run": the move's picture and its other choice, side by side (or just the move's, if the other may not show).
    const alt = (id?: string) => (id === 'curl' ? 'block-run' : undefined);
    expect(visualFor(step({ exerciseId: 'curl' }), ok, blockArt, alt)).toEqual({ kind: 'pair', ids: ['curl', 'block-run'] });
    expect(visualFor(step({ exerciseId: 'curl' }), (id) => id === 'curl', blockArt, alt)).toEqual({ kind: 'pose', id: 'curl' });
    expect(visualFor(step({ exerciseId: 'curl', showArt: false }), ok, blockArt)).toBeUndefined();
    expect(visualFor(step({ kind: 'rest', name: 'Rest' }), ok, blockArt)).toBeUndefined();
  });
});
