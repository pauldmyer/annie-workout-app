import { describe, expect, test } from 'vitest';
import { Beeper, beepPlan, HIGH, LOW } from './beeps';

describe('beepPlan', () => {
  test('one beep per second, then the high tone exactly at the end', () => {
    expect(beepPlan(3000, 3)).toEqual([{ at: 0, high: false }, { at: 1, high: false }, { at: 2, high: false }, { at: 3, high: true }]);
    expect(beepPlan(10000, 10).filter((b) => !b.high)).toHaveLength(10);
    expect(beepPlan(5000, 5).at(-1)).toEqual({ at: 5, high: true });
  });
  test('joining late skips seconds already past, never a half-second early beep', () => {
    expect(beepPlan(2400, 3)).toEqual([{ at: 0.3999999999999999, high: false }, { at: 1.4, high: false }, { at: 2.4, high: true }]);
    expect(beepPlan(2980, 3)[0]).toEqual({ at: 0, high: false }); // a tick 20 ms late still beeps "3"
  });
  test('a tick that runs late still gets all three low beeps (the first plays at once), then the high', () => {
    // A phone checks the time every ~100 ms; noticing the countdown 200 ms late must not drop "three".
    const plan = beepPlan(2800, 3);
    expect(plan.filter((b) => !b.high)).toHaveLength(3);
    expect(plan[0]).toEqual({ at: 0, high: false });
    expect(plan.filter((b) => b.high)).toEqual([{ at: 2.8, high: true }]);
  });
  test('nothing left, nothing planned', () => {
    expect(beepPlan(0, 10)).toEqual([]);
  });
});

// A minimal fake AudioContext that records what gets scheduled.
function fakeCtx() {
  const started: { freq: number; at: number }[] = [];
  const stopped: number[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect(n: unknown) { return n; }, disconnect() {}, gain: param() });
  const ctx = {
    state: 'running',
    currentTime: 100,
    destination: {},
    createGain: () => node(),
    createOscillator: () => {
      const o = { ...node(), type: 'sine', frequency: { value: 0 }, onended: null, start(at: number) { started.push({ freq: o.frequency.value, at }); }, stop(at: number) { stopped.push(at); } };
      return o;
    },
  };
  return { ctx: ctx as unknown as AudioContext, started, stopped };
}

describe('Beeper', () => {
  test('schedules low pips and the high tone on the audio clock, once per interval', () => {
    const f = fakeCtx();
    const b = new Beeper(() => f.ctx);
    expect(b.schedule(3000, 3)).toBe(true);
    const mains = f.started.filter((s) => s.freq === LOW.freq || s.freq === HIGH.freq);
    expect(mains).toEqual([{ freq: LOW.freq, at: 100 }, { freq: LOW.freq, at: 101 }, { freq: LOW.freq, at: 102 }, { freq: HIGH.freq, at: 103 }]);
    expect(b.schedule(2000, 3)).toBe(false); // already planned for this interval
    expect(b.msUntilQuiet()).toBeCloseTo((3 + HIGH.seconds) * 1000);
    b.next();
    expect(b.schedule(3000, 3)).toBe(true);
  });
  test('stop cancels everything and allows a fresh plan', () => {
    const f = fakeCtx();
    const b = new Beeper(() => f.ctx);
    b.schedule(10000, 10);
    b.stop();
    expect(f.stopped.filter((t) => t === 100.03).length).toBe(22); // 11 tones × 2 oscillators
    expect(b.msUntilQuiet()).toBe(0);
    expect(b.schedule(5000, 5)).toBe(true);
  });
  test('stays silent when audio isn’t running', () => {
    const f = fakeCtx();
    (f.ctx as unknown as { state: string }).state = 'suspended';
    expect(new Beeper(() => f.ctx).schedule(3000, 3)).toBe(false);
    expect(new Beeper(() => null).schedule(3000, 3)).toBe(false);
  });
});
