import { describe, expect, test } from 'vitest';
import { createTimer, type TimerStep } from './engine';
import { replayTimer } from './live-replay';
import type { LivePress } from '../../shared/live';

// A phone that joins the live class must land exactly where the class TV is, whatever the TV did
// (pause, skip, back, +30 rest), and whenever the phone joins. The TV's own timer is the reference.

const steps: TimerStep[] = [
  { kind: 'work', seconds: 10 }, // the lead-in
  { kind: 'work', seconds: 45 }, { kind: 'rest', seconds: 15 },
  { kind: 'work', seconds: 45 }, { kind: 'rest', seconds: 15 },
  { kind: 'work', seconds: 45 },
];

/** The TV: a real timer on a fake clock, recording each press with its time (server clock = TV clock + skew). */
function tv(skew: number) {
  let clock = 1_000_000;
  const timer = createTimer(steps, () => clock, 3);
  const presses: LivePress[] = [];
  const press = (a: LivePress['a']) => {
    timer.tick();
    if (a === 'start' || a === 'resume') timer.start(); else if (a === 'pause') timer.pause(); else if (a === 'skip') timer.skip(); else if (a === 'back') timer.back(); else timer.addRest();
    presses.push({ a, t: clock + skew });
  };
  return { timer, presses, press, at: (ms: number) => { clock = ms; }, now: () => clock };
}

/** A phone joining at the TV's time `when`, its own clock `phoneOffset` ms away from the TV's. */
function phone(t: ReturnType<typeof tv>, skew: number, phoneOffset: number) {
  let clock = t.now() + phoneOffset;
  const timer = replayTimer(steps, t.presses, (server) => server - skew + phoneOffset, () => clock, 3);
  return { timer, at: (tvMs: number) => { clock = tvMs + phoneOffset; } };
}

const same = (a: ReturnType<typeof createTimer>, b: ReturnType<typeof createTimer>) => {
  a.tick(); b.tick();
  const va = a.view(), vb = b.view();
  expect(vb.phase).toBe(va.phase);
  expect(vb.index).toBe(va.index);
  expect(Math.abs(vb.left - va.left)).toBeLessThan(1);
  expect(vb.length).toBe(va.length);
};

describe('a phone in the live class lands where the TV is', () => {
  test('after the TV was closed and picked up again, even if its pause never arrived', () => {
    const t = tv(4321);
    const T0 = t.now();
    t.press('start');
    t.at(T0 + 70_000); t.press('addRest'); // no-op unless resting: 70 s is the 2nd exercise
    t.at(T0 + 80_000); t.press('pause');
    const { index, left } = t.timer.view();
    t.presses.pop(); // the pause was lost with the app
    t.at(T0 + 600_000); t.press('resume'); // ten minutes later
    t.presses.at(-1)!.place = { index, left };
    t.at(T0 + 605_000);
    same(t.timer, phone(t, 4321, 7500).timer);
    delete t.presses.at(-1)!.place; // without the place, the phone would have run on
    const p = phone(t, 4321, 7500).timer; p.tick();
    expect(p.view().phase).toBe('done');
  });

  test('through start, pause, resume, skip, back and +30 rest, joining at any moment', () => {
    const t = tv(4321);
    const T0 = t.now();
    const script: [number, LivePress['a']][] = [[0, 'start'], [12_300, 'pause'], [20_000, 'resume'], [40_000, 'skip'], [41_500, 'back'], [44_000, 'back'], [100_000, 'addRest'], [131_000, 'skip']];
    for (const [ms, a] of script) { t.at(T0 + ms); t.press(a); }
    // Join at many moments after the last press, on a phone whose clock is 7.5 s off.
    for (const later of [131_000, 131_250, 140_000, 175_000, 240_000]) {
      t.at(T0 + later);
      const p = phone(t, 4321, -7500);
      p.at(T0 + later);
      same(t.timer, p.timer);
      // …and both keep in step afterwards.
      for (const step of [999, 15_000, 33_333]) { t.at(T0 + later + step); p.at(T0 + later + step); same(t.timer, p.timer); }
    }
  });

  test('joining while paused stays paused with the same time left; before Start there is nothing to join', () => {
    const t = tv(0);
    const T0 = t.now();
    expect(replayTimer(steps, [], (x) => x, () => T0, 3).view().phase).toBe('ready');
    t.press('start'); t.at(T0 + 30_000); t.press('pause');
    t.at(T0 + 90_000);
    const p = phone(t, 0, 0);
    expect(p.timer.view().phase).toBe('paused');
    same(t.timer, p.timer);
  });

  test('after the end, a phone shows the end too', () => {
    const t = tv(0);
    const T0 = t.now();
    t.press('start');
    t.at(T0 + 1_000_000);
    const p = phone(t, 0, 0);
    p.at(T0 + 1_000_000);
    same(t.timer, p.timer);
    expect(p.timer.view().phase).toBe('done');
  });
});
