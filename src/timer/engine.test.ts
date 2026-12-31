import { describe, expect, test } from 'vitest';
import { createTimer } from './engine';
import { compile, order, total } from '../../shared/compile';
import { BANK } from '../../shared/bank';
import { CIRCUITS, formatA, formatB } from '../../shared/templates';
import type { Section } from '../../shared/types';

// Ported from reference/annie-timer/tests/timer.test.cjs (same expectations, generic steps).
const steps3 = (work: number, rest: number, rounds = 1) => {
  const out: { kind: 'work' | 'rest'; seconds: number; name: string }[] = [];
  const names = ['Narrow Squat', 'Hammer Curl', 'Overhead Tricep Extensions'];
  for (let r = 1; r <= rounds; r++)
    names.forEach((name, i) => {
      out.push({ kind: 'work', seconds: work, name });
      if (rest && (r < rounds || i < names.length - 1)) out.push({ kind: 'rest', seconds: rest, name: 'Rest' });
    });
  return out;
};
const fresh = (work = 5, rest = 2, rounds = 1, countdown = 10) => {
  let t = 0;
  const m = createTimer(steps3(work, rest, rounds), () => t, countdown);
  return { m, at(v: number) { t = v; return m.tick(); }, view: () => m.view() };
};

describe('engine (reference behavior)', () => {
  test('counts from ten once per second; interval end hands over to rest', () => {
    const x = fresh(12, 2);
    x.m.start();
    expect(x.at(1999)).toBe(null);
    for (let ms = 2000; ms <= 11000; ms += 1000) {
      expect(x.at(ms)).toBe('count');
      expect(Math.ceil(x.view().left / 1000)).toBe(12 - ms / 1000);
      expect(x.at(ms + 50)).toBe(null);
    }
    expect(x.at(12000)).toBe('intervalEnd');
    expect(x.view().current!.kind).toBe('rest');
    expect(x.view().left).toBe(2000);
  });
  test('pause preserves remaining time; resume uses a new deadline', () => {
    const x = fresh();
    x.m.start(); x.at(1500); x.m.pause(); x.at(11000);
    expect(x.view().left).toBe(3500);
    x.m.start(); x.at(14499); expect(x.view().index).toBe(0); x.at(14500); expect(x.view().index).toBe(1);
  });
  test('skip while paused and extend rest without losing elapsed time', () => {
    const x = fresh();
    x.m.start(); x.at(1200); x.m.pause(); x.m.skip(); x.m.addRest();
    expect(x.view().phase).toBe('paused'); expect(x.view().left).toBe(32000);
    x.m.start(); x.at(33000); expect(x.view().left).toBe(200); x.at(33200); expect(x.view().index).toBe(2);
  });
  test('+30 s does nothing during work', () => {
    const x = fresh(); x.m.start(); x.at(1000); x.m.addRest(); expect(x.view().left).toBe(4000);
  });
  test('catches up across late ticks and finishes', () => {
    const x = fresh();
    x.m.start(); x.at(8500); expect(x.view().index).toBe(2); expect(x.view().left).toBe(3500);
    expect(x.at(19000)).toBe('done'); expect(x.view().phase).toBe('done'); expect(x.at(20000)).toBe(null);
  });
  test('five-second option counts 5..1', () => {
    const x = fresh(12, 5, 1, 5); x.m.start();
    expect(x.at(6999)).toBe(null);
    for (let ms = 7000; ms <= 11000; ms += 1000) expect(x.at(ms)).toBe('count');
    expect(x.at(12000)).toBe('intervalEnd');
  });
});

const byId = new Map(BANK.map((e) => [e.id, e]));
const sec = (kind: Section['kind'], rounds: number, n: number): Section => ({ id: 's', name: 'Set 1', kind, rounds, moves: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, exerciseId: BANK[i]!.id })), after: null });

describe('compile', () => {
  test('section types: circuit ABAB, straight AABB, one pass AB', () => {
    expect(order(sec('circuit', 2, 2))).toEqual([[0, 1], [1, 1], [0, 2], [1, 2]]);
    expect(order(sec('straight', 2, 2))).toEqual([[0, 1], [0, 2], [1, 1], [1, 2]]);
    expect(order(sec('once', 3, 2))).toEqual([[0, 1], [1, 1]]);
  });
  test('every card resolves to known moves and never ends on a rest', () => {
    for (const c of CIRCUITS) {
      const w = c.build();
      for (const s of w.sections) for (const m of s.moves) expect(byId.has(m.exerciseId), m.exerciseId).toBe(true);
      const steps = compile(w, byId);
      expect(steps.at(-1)!.kind).toBe('work');
      expect(steps[0]!.kind).toBe('work');
    }
  });
  test('card #01 (4×4, 2×, 2:30 between sets) runs 38:30', () => {
    const steps = compile(CIRCUITS[0]!.build(), byId);
    expect(steps.filter((s) => s.kind === 'work')).toHaveLength(32);
    // per set: 8×45 + 7×15 = 465 s; 4 sets + 3 × 150 s
    expect(total(steps)).toBe(4 * 465 + 3 * 150);
  });
  test('3×3 card: sets 1–3 three rounds, core two', () => {
    const steps = compile(CIRCUITS[4]!.build(), byId);
    expect(total(steps)).toBe(3 * (9 * 45 + 8 * 15) + (6 * 45 + 5 * 15) + 3 * 150);
  });
  test('Format A/B with moves use the class transition and closing', () => {
    for (const make of [formatA, formatB]) {
      const w = make();
      w.sections.forEach((s, i) => (s.moves = BANK.slice(i * 4, i * 4 + (make === formatA ? 4 : 3)).map((e, k) => ({ id: `${i}${k}`, exerciseId: e.id }))));
      const steps = compile(w, byId);
      const names = steps.map((s) => s.name);
      expect(names.filter((n) => n === 'Cardio')).toHaveLength(3);
      expect(steps.filter((s) => s.block === 'Plank & stretch' && s.kind === 'work' && s.name !== 'Plank')).toHaveLength(14);
      expect(steps.at(-1)!.name).toBe('Standing Quad Stretch');
    }
  });
  test('empty sections are skipped', () => {
    const w = formatA();
    expect(compile(w, byId)).toEqual([]);
  });
});

describe('countdown options (10 / 5 / 3, changeable mid-workout)', () => {
  test('three-second option counts 3..1', () => {
    const x = fresh(12, 5, 1, 3); x.m.start();
    expect(x.at(8999)).toBe(null);
    for (let ms = 9000; ms <= 11000; ms += 1000) expect(x.at(ms)).toBe('count');
    expect(x.at(12000)).toBe('intervalEnd');
  });
  test('unknown values fall back to ten', () => {
    const x = fresh(12, 5, 1, 7); x.m.start();
    expect(x.at(1999)).toBe(null);
    expect(x.at(2000)).toBe('count');
  });
  test('switching from 10 to 3 mid-count stops the counting until three', () => {
    const x = fresh(12, 5); x.m.start();
    expect(x.at(2000)).toBe('count');
    x.m.setCountdown(3);
    for (let ms = 3000; ms <= 8000; ms += 1000) expect(x.at(ms)).toBe(null);
    expect(x.at(9000)).toBe('count');
    expect(x.view().left).toBe(3000);
  });
  test('switching from 3 to 10 joins at the current whole second', () => {
    const x = fresh(12, 5, 1, 3); x.m.start();
    expect(x.at(4000)).toBe(null);
    x.m.setCountdown(10);
    expect(x.at(4100)).toBe('count');
    expect(Math.ceil(x.view().left / 1000)).toBe(8);
  });
});

describe('"That\'s halfway" (opt-in)', () => {
  type S = { kind: 'work' | 'rest'; seconds: number; name: string; block?: string };
  const rule = { eligible: (s: S) => s.kind === 'work' && !s.block, minSeconds: 10, clearOfCountdown: 1.5 };
  const run = (steps: S[], countdown = 3) => {
    let t = 0;
    const m = createTimer(steps, () => t, countdown, rule);
    const events: [number, string][] = [];
    const at = (v: number) => { t = v; const e = m.tick(); if (e) events.push([v, e]); return e; };
    return { m, at, events, halfways: () => events.filter(([, e]) => e === 'halfway').map(([v]) => v), setT: (v: number) => { t = v; } };
  };
  const walk = (x: ReturnType<typeof run>, to: number, step = 100) => { for (let v = step; v <= to; v += step) x.at(v); };

  test('fires exactly once, at the midpoint of each work interval (22.5 s of 45)', () => {
    const x = run([{ kind: 'work', seconds: 45, name: 'A' }, { kind: 'rest', seconds: 15, name: 'Rest' }, { kind: 'work', seconds: 60, name: 'B' }]);
    x.m.start();
    walk(x, 120_000);
    expect(x.halfways()).toEqual([22_500, 45_000 + 15_000 + 30_000]);
  });
  test('never in rests or block items', () => {
    const x = run([{ kind: 'rest', seconds: 40, name: 'Rest' }, { kind: 'work', seconds: 30, name: 'Cardio', block: 'Between sets' }]);
    x.m.start();
    walk(x, 70_000);
    expect(x.halfways()).toEqual([]);
  });
  test('skipped under 10 s, and when the midpoint is within 1.5 s of the countdown', () => {
    const short = run([{ kind: 'work', seconds: 9, name: 'A' }]);
    short.m.start(); walk(short, 9_000);
    expect(short.halfways()).toEqual([]);
    // 20 s with a 10 s countdown: midpoint (10 s left) is exactly where the countdown starts.
    const close = run([{ kind: 'work', seconds: 20, name: 'A' }], 10);
    close.m.start(); walk(close, 20_000);
    expect(close.halfways()).toEqual([]);
    // 10 s with a 3 s countdown: midpoint at 5 s left, 2 s clear of the countdown → plays.
    const ok = run([{ kind: 'work', seconds: 10, name: 'A' }], 3);
    ok.m.start(); walk(ok, 10_000);
    expect(ok.halfways()).toEqual([5_000]);
    // 30 s lightning round with a 10 s countdown: 15 s left, 5 s clear → plays.
    const lightning = run([{ kind: 'work', seconds: 30, name: 'A' }], 10);
    lightning.m.start(); walk(lightning, 30_000);
    expect(lightning.halfways()).toEqual([15_000]);
  });
  test('not replayed after pause/resume past the midpoint', () => {
    const x = run([{ kind: 'work', seconds: 45, name: 'A' }]);
    x.m.start(); walk(x, 23_000);
    x.m.pause(); x.setT(60_000); x.m.start();
    for (let v = 60_100; v <= 82_000; v += 100) x.at(v);
    expect(x.halfways()).toEqual([22_500]);
  });
  test('pausing before the midpoint still plays it once, on time after resume', () => {
    const x = run([{ kind: 'work', seconds: 45, name: 'A' }]);
    x.m.start(); walk(x, 20_000);
    x.m.pause(); x.setT(50_000); x.m.start();
    for (let v = 50_100; v <= 60_000; v += 100) x.at(v);
    expect(x.halfways()).toEqual([52_500]);
  });
  test('skip starts the next interval from now: its own midpoint, once', () => {
    const x = run([{ kind: 'work', seconds: 45, name: 'A' }, { kind: 'work', seconds: 30, name: 'B' }]);
    x.m.start(); walk(x, 25_000);
    x.m.skip();
    for (let v = 25_100; v <= 60_000; v += 100) x.at(v);
    expect(x.halfways()).toEqual([22_500, 40_000]);
  });
  test('a late tick far past the midpoint stays quiet', () => {
    const x = run([{ kind: 'work', seconds: 45, name: 'A' }]);
    x.m.start(); x.at(1_000); x.at(30_000); x.at(30_100);
    expect(x.halfways()).toEqual([]);
  });
});
