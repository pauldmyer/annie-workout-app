import { describe, expect, test } from 'vitest';
import { classLabel, classesFor, seesClassWorkout } from './classes';
import type { ClassGroup } from './types';

const six: ClassGroup = { id: 'k6', name: '6 am class', time: '06:00', memberIds: ['ana', 'both'] };
const seven: ClassGroup = { id: 'k7', name: '7 am class', time: '07:00', memberIds: ['ben', 'both'] };
const ks = [six, seven];

describe('classes', () => {
  test('not set up: everyone sees every class workout (as before)', () => {
    expect(seesClassWorkout(undefined, 'anyone', { type: 'class' })).toBe(true);
    expect(classLabel(undefined, { type: 'class' })).toBe('Class');
    expect(classesFor(undefined, { type: 'class' })).toEqual([]);
  });
  test('a workout for one class shows only to its people; both classes to both', () => {
    const toSix = { type: 'class' as const, classIds: ['k6'] };
    expect(seesClassWorkout(ks, 'ana', toSix)).toBe(true);
    expect(seesClassWorkout(ks, 'ben', toSix)).toBe(false);
    expect(seesClassWorkout(ks, 'both', toSix)).toBe(true);
    expect(seesClassWorkout(ks, 'ben', { type: 'class' })).toBe(true); // older workouts: every class
  });
  test('in no class: no class workouts at all; a person audience is never a class one', () => {
    expect(seesClassWorkout(ks, 'loner', { type: 'class' })).toBe(false);
    expect(seesClassWorkout(ks, 'ana', { type: 'person', clientId: 'ana' })).toBe(false);
  });
  test('labels', () => {
    expect(classLabel(ks, { type: 'class', classIds: ['k7'] })).toBe('7 am class');
    expect(classLabel(ks, { type: 'class' })).toBe('6 am class & 7 am class');
    expect(classLabel([six], { type: 'class', classIds: ['k6'] })).toBe('Class');
    expect(classLabel([...ks, { id: 'k9', name: '9 am', time: null, memberIds: [] }], { type: 'class' })).toBe('All classes');
    expect(classLabel(ks, { type: 'class', classIds: ['gone'] })).toBe('No class');
  });
});
