import { beforeEach, describe, expect, it } from 'vitest';
import { createTimer, type TimerStep } from './engine';
import { clearProgress, loadProgress, PROGRESS_MAX_AGE_MS, progressKeyFor, saveProgress, savedStation, timerAt } from './progress';

const steps: TimerStep[] = [
  { kind: 'rest', seconds: 10 },
  { kind: 'work', seconds: 40 },
  { kind: 'rest', seconds: 20 },
  { kind: 'work', seconds: 40 },
];

beforeEach(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
});

describe('timerAt', () => {
  it('is paused at the saved step with the saved time left', () => {
    const t = timerAt(steps, 2, 12_500, () => 0, 3);
    expect(t.view()).toMatchObject({ phase: 'paused', index: 2, left: 12_500 });
  });

  it('then runs like any timer: Resume counts down from there and moves on', () => {
    let now = 1_000_000;
    const t = timerAt(steps, 2, 12_500, () => now, 3);
    t.start();
    now += 12_000;
    t.tick();
    expect(t.view()).toMatchObject({ phase: 'running', index: 2 });
    now += 1_000;
    t.tick();
    expect(t.view()).toMatchObject({ phase: 'running', index: 3, left: 39_500 });
  });

  it('matches a timer that got there by itself', () => {
    let now = 0;
    const real = createTimer(steps, () => now, 3);
    real.start();
    now = 10_000 + 40_000 + 5_000;
    real.tick();
    real.pause();
    const v = real.view();
    expect(timerAt(steps, v.index, v.left, () => 0, 3).view()).toMatchObject({ phase: 'paused', index: v.index, left: v.left });
  });

  it('keeps a +30 on a rest; an exercise never gets longer than it is', () => {
    expect(timerAt(steps, 2, 45_000, () => 0, 3).view()).toMatchObject({ phase: 'paused', index: 2, left: 45_000, length: 50_000 });
    expect(timerAt(steps, 1, 50_000, () => 0, 3).view()).toMatchObject({ index: 1, left: 40_000 });
  });
});

describe('saved place', () => {
  const key = progressKeyFor('pub1', undefined, 'solo');

  it('comes back for the same workout, started the same way', () => {
    saveProgress(key, 4, 3, 8_000);
    expect(loadProgress(key, 4)).toMatchObject({ index: 3, left: 8_000 });
    expect(loadProgress(progressKeyFor('pub1', 2, 'solo'), 4)).toBeNull();
    expect(loadProgress(progressKeyFor('pub2', undefined, 'solo'), 4)).toBeNull();
    expect(loadProgress(key, 5)).toBeNull(); // different steps: start fresh
  });

  it('is forgotten after three hours, and when cleared', () => {
    saveProgress(key, 4, 3, 8_000);
    expect(loadProgress(key, 4, Date.now() + PROGRESS_MAX_AGE_MS + 1)).toBeNull();
    clearProgress(progressKeyFor('other', undefined, 'solo'));
    expect(loadProgress(key, 4)).not.toBeNull(); // clearing another workout leaves it
    clearProgress(key);
    expect(loadProgress(key, 4)).toBeNull();
  });

  it('a station circuit remembers its starting station', () => {
    saveProgress(progressKeyFor('fri', 3, 'solo'), 30, 7, 5_000);
    expect(savedStation('fri')).toBe(3);
    expect(savedStation('other')).toBeNull();
    saveProgress(progressKeyFor('fri', undefined, 'board'), 30, 7, 5_000);
    expect(savedStation('fri')).toBeNull();
  });
});
