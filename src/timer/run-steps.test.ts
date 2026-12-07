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
