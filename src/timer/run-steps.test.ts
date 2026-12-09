import { describe, expect, test } from 'vitest';
import { TIMER_DEFAULTS } from '../../shared/template-defaults';
import { countsDown, withLeadIn, type RunStep } from './run-steps';

const step = (kind: 'work' | 'rest', name: string, extra: Partial<RunStep> = {}): RunStep =>
  ({ kind, name, seconds: 30, section: 0, sectionName: 'Set 1', round: 1, rounds: 1, ...extra }) as RunStep;

describe('the countdown plays at the end of exercises, not rests (Paul, Dec 6 2026)', () => {
  test('the default', () => expect(TIMER_DEFAULTS.countdownInRests).toBe(false));
  test('exercises and block items count down', () => {
    expect(countsDown(step('work', 'Goblet Squat'))).toBe(true);
    expect(countsDown(step('work', 'Run or Farmer Carry', { block: 'Between sets' }))).toBe(true);
    expect(countsDown(step('work', 'Child’s Pose', { block: 'Plank & stretch' }))).toBe(true);
  });
  test('the "Get ready" lead-in still ends with the countdown', () => {
    expect(countsDown(withLeadIn([step('work', 'Goblet Squat')])[0])).toBe(true);
  });
  test('rests, switches and breaks run out quietly', () => {
    expect(countsDown(step('rest', 'Rest'))).toBe(false);
    expect(countsDown(step('rest', 'Switch'))).toBe(false);
    expect(countsDown(step('rest', 'Break', { block: 'Between sets' }))).toBe(false);
    expect(countsDown(undefined)).toBe(false);
  });
});

describe('the lead-in for a workout that opens with its warm-up (Luke, Dec 8 2026)', () => {
  const step = (o: Partial<RunStep>): RunStep => ({ kind: 'work', name: 'X', cue: '', seconds: 20, section: -1, sectionName: 'Warm-up', round: 1, rounds: 1, ...o });
  test('"Starting warm-up in ten seconds.": marked warm-up; the count starts at the tap (10 s)', () => {
    const [lead] = withLeadIn([step({ name: 'High Knees', block: 'Warm-up', warmup: true }), step({ name: 'Squat', section: 0 })]);
    expect(lead).toMatchObject({ lead: true, warmup: true, seconds: 10 });
  });
  test('no warm-up first: the usual "Starting in ten seconds.", the same 10 s from the tap', () => {
    const [lead] = withLeadIn([step({ name: 'Squat', section: 0 })]);
    expect(lead).toMatchObject({ lead: true, seconds: 10 });
    expect(lead!.warmup).toBeUndefined();
  });
});
