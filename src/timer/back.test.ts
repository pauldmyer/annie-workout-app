import { describe, expect, test } from 'vitest';
import { BACK_WINDOW_MS, backTarget, createTimer, type HalfwayRule, type Phase } from './engine';
import { withLeadIn, type RunStep } from './run-steps';
import { compile } from '../../shared/compile';
import { BANK } from '../../shared/bank';
import { blankFrom } from '../../shared/templates';
import type { Workout } from '../../shared/types';

// Back (docs/timing-rules.md → Back): a music player's back button for the running timer.
// backTarget() is the pure rule; createTimer().back() applies it with the reference semantics
// (from now like skip, paused stays paused, +30 dropped, halfway/countdown once per run).

const byId = new Map(BANK.map((e) => [e.id, e]));
function filled(w: Workout): Workout {
  let n = 0;
  for (const s of w.sections) s.moves = Array.from({ length: s.slots ?? 0 }, () => ({ id: `m${n}`, exerciseId: BANK[n++ % BANK.length]!.id }));
  return w;
}
/** A template as the timer runs it: the lead-in, then the compiled workout. */
// Without the warm-up, so the step numbers below stay those of the sets (the warm-up is a block like any other).
const run = (id: '4x2' | '3x3' | 'friday') => withLeadIn(compile(filled(blankFrom(id, { warmup: null })), byId));

const where = (steps: readonly RunStep[], index: number, elapsedMs: number, opts: { sinceBackMs?: number; phase?: Phase } = {}) =>
  backTarget(steps, { phase: opts.phase ?? 'running', index, elapsedMs, sinceBackMs: opts.sinceBackMs ?? Infinity });
/** The index of the n-th (0-based) step matching `pred`. */
const nth = (steps: readonly RunStep[], pred: (s: RunStep) => boolean, n = 0) => steps.map((s, i) => (pred(s) ? i : -1)).filter((i) => i >= 0)[n]!;

describe('backTarget (the rule)', () => {
  const steps = run('4x2');
  const first = 1; // the first exercise; the lead-in is step 0
  const isMove = (s: RunStep) => s.kind === 'work' && !s.block;

  test('more than 3 s into a work interval: restart it', () => {
    expect(where(steps, first, 3_001)).toEqual({ index: first, restart: true });
    expect(where(steps, first, 40_000)).toEqual({ index: first, restart: true });
    const second = nth(steps, isMove, 1);
    expect(where(steps, second, 10_000)).toEqual({ index: second, restart: true });
  });

  test('within its first 3 s (3 s exactly included): the previous work interval, passing over the rest', () => {
    const second = nth(steps, isMove, 1);
    expect(steps[second - 1]!.kind).toBe('rest');
    expect(where(steps, second, 0)).toEqual({ index: second - 2, restart: false });
    expect(where(steps, second, BACK_WINDOW_MS)).toEqual({ index: second - 2, restart: false });
  });

  test('a second tap within 3 s of the previous Back: the previous work interval, however far in', () => {
    const second = nth(steps, isMove, 1);
    expect(where(steps, second, 20_000, { sinceBackMs: 2_999 })).toEqual({ index: second - 2, restart: false });
    expect(where(steps, second, 20_000, { sinceBackMs: 3_001 })).toEqual({ index: second, restart: true });
  });

  test('during a rest (early or late, +30 or not): the work interval just finished', () => {
    const rest = first + 1;
    expect(steps[rest]!.kind).toBe('rest');
    expect(where(steps, rest, 0)).toEqual({ index: first, restart: false });
    expect(where(steps, rest, 14_000)).toEqual({ index: first, restart: false });
    expect(where(steps, rest, 40_000)).toEqual({ index: first, restart: false });
  });

  test('the lead-in: Back restarts it, early or late', () => {
    expect(steps[0]!.lead).toBe(true);
    expect(where(steps, 0, 0)).toEqual({ index: 0, restart: true });
    expect(where(steps, 0, 8_000)).toEqual({ index: 0, restart: true });
  });

  test("the first exercise's first 3 s: back to the lead-in; later, restart the exercise", () => {
    expect(where(steps, first, 2_000)).toEqual({ index: 0, restart: false });
    expect(where(steps, first, 5_000)).toEqual({ index: first, restart: true });
  });

  test('without a lead-in, the first exercise just restarts', () => {
    const bare = compile(filled(blankFrom('4x2', { warmup: null })), byId);
    expect(where(bare, 0, 1_000)).toEqual({ index: 0, restart: true });
  });

  test('circuits: round 2 opens → the last move of round 1, passing over its rest', () => {
    const r2 = steps.findIndex((s) => s.section === 0 && s.round === 2 && isMove(s));
    const lastOfR1 = steps.findLastIndex((s) => s.section === 0 && s.round === 1 && isMove(s));
    expect(steps.slice(lastOfR1 + 1, r2).every((s) => s.kind === 'rest')).toBe(true);
    expect(where(steps, r2, 1_000)).toEqual({ index: lastOfR1, restart: false });
  });

  test('between-sets block: Cardio → the last move of the set; Run → Cardio; Break → Run; set 2 opens → Run', () => {
    const cardio = nth(steps, (s) => s.name === 'Cardio');
    const lastMove = steps.findLastIndex((s, i) => i < cardio && isMove(s));
    expect(steps[cardio - 1]).toMatchObject({ kind: 'rest', block: 'Between sets' });
    expect(where(steps, cardio, 0)).toEqual({ index: lastMove, restart: false });
    expect(where(steps, cardio - 1, 5_000)).toEqual({ index: lastMove, restart: false }); // the block's own Rest
    expect(where(steps, cardio, 10_000)).toEqual({ index: cardio, restart: true });
    const run1 = nth(steps, (s) => s.name === 'Run or Farmer Carry');
    expect(where(steps, run1 - 1, 0)).toEqual({ index: cardio, restart: false }); // the Rest after Cardio
    expect(where(steps, run1, 2_000)).toEqual({ index: cardio, restart: false });
    const brk = nth(steps, (s) => s.name === 'Break');
    expect(steps[brk]!.kind).toBe('rest');
    expect(where(steps, brk, 60_000)).toEqual({ index: run1, restart: false });
    const set2 = steps.findIndex((s) => s.section === 1 && isMove(s));
    expect(set2).toBe(brk + 1);
    expect(where(steps, set2, 0)).toEqual({ index: run1, restart: false });
  });

  test('closing block: Plank → the last core move, passing over the rest; a stretch → the one before it', () => {
    const plank = nth(steps, (s) => s.name === 'Plank');
    expect(where(steps, plank, 0)).toEqual({ index: plank - 2, restart: false });
    expect(where(steps, plank + 1, 0)).toEqual({ index: plank, restart: false });
    expect(where(steps, plank + 5, 1_000)).toEqual({ index: plank + 4, restart: false });
  });

  test('the last step, and after the end: the start of the last work interval', () => {
    const last = steps.length - 1;
    expect(steps[last]!.name).toBe('Standing Quad Stretch');
    expect(where(steps, last, 10_000)).toEqual({ index: last, restart: true });
    expect(where(steps, last, 1_000)).toEqual({ index: last - 1, restart: false });
    expect(where(steps, steps.length, 0, { phase: 'done' })).toEqual({ index: last, restart: false });
  });

  test('before Start, or with nothing to run: nowhere', () => {
    expect(where(steps, 0, 0, { phase: 'ready' })).toBeNull();
    expect(backTarget([], { phase: 'done', index: 0, elapsedMs: 0, sinceBackMs: Infinity })).toBeNull();
  });

  test('paused: the same rule (the clock position decides, not the wall clock)', () => {
    const second = nth(steps, isMove, 1);
    expect(where(steps, second, 10_000, { phase: 'paused' })).toEqual({ index: second, restart: true });
    expect(where(steps, second, 1_000, { phase: 'paused' })).toEqual({ index: second - 2, restart: false });
  });

  describe('Friday Circuit (stations, between rounds, lightning round)', () => {
    const fri = run('friday');
    const station = (round: number, n: number) => fri.findIndex((s) => s.station === n && s.round === round && s.kind === 'work' && !s.block);

    test('a switch → the station just finished; the next station opens → the one before', () => {
      const s5 = station(1, 5);
      expect(fri[s5 + 1]!.kind).toBe('rest'); // the switch
      expect(where(fri, s5 + 1, 3_000)).toEqual({ index: s5, restart: false });
      expect(where(fri, station(1, 6), 0)).toEqual({ index: s5, restart: false });
    });
    test('round 2 opens → the between-rounds Run, passing over the Break; the Run → station 13', () => {
      const run1 = fri.findIndex((s) => s.name === 'Run' && s.block);
      expect(fri[run1 + 1]).toMatchObject({ name: 'Break', kind: 'rest' });
      expect(where(fri, station(2, 1), 0)).toEqual({ index: run1, restart: false });
      expect(where(fri, run1, 1_000)).toEqual({ index: station(1, 13), restart: false });
      expect(where(fri, run1 + 1, 30_000)).toEqual({ index: run1, restart: false }); // during the Break
    });
    test('the lightning round (0:30 / 0:10): the same rule', () => {
      const s3 = station(3, 3);
      expect(fri[s3]!.seconds).toBe(30);
      expect(where(fri, s3, 2_000)).toEqual({ index: station(3, 2), restart: false });
      expect(where(fri, s3, 4_000)).toEqual({ index: s3, restart: true });
    });
  });
});

// The engine applying it: generic steps, a fake clock.
type S = { kind: 'work' | 'rest'; seconds: number; name: string; block?: string };
const W = (name: string, seconds = 45): S => ({ kind: 'work', seconds, name });
const R = (seconds = 15): S => ({ kind: 'rest', seconds, name: 'Rest' });
const halfwayRule: HalfwayRule<S> = { eligible: (s) => s.kind === 'work' && !s.block, minSeconds: 10, clearOfCountdown: 1.5 };
function clock(steps: S[], countdown = 3, halfway?: HalfwayRule<S>) {
  let t = 0;
  const m = createTimer(steps, () => t, countdown, halfway);
  const events: [number, string][] = [];
  const at = (v: number) => { t = v; const e = m.tick(); if (e) events.push([v, e]); return e; };
  const walk = (to: number, step = 100) => { for (let v = t + step; v <= to; v += step) at(v); };
  return { m, at, walk, events, set: (v: number) => { t = v; }, view: () => m.view(), of: (e: string) => events.filter(([, x]) => x === e).map(([v]) => v) };
}

describe('createTimer().back()', () => {
  test('restart: full length again, from now (like skip)', () => {
    const x = clock([W('A'), R(), W('B')]);
    x.m.start(); x.at(10_000);
    x.m.back();
    expect(x.view()).toMatchObject({ phase: 'running', index: 0, left: 45_000, length: 45_000 });
    x.at(54_999); expect(x.view().index).toBe(0);
    expect(x.at(55_000)).toBe('intervalEnd'); expect(x.view().index).toBe(1);
  });

  test('previous work interval, passing over the rest, from now', () => {
    const x = clock([W('A'), R(), W('B')]);
    x.m.start(); x.at(61_000); // 1 s into B
    expect(x.view().index).toBe(2);
    x.m.back();
    expect(x.view()).toMatchObject({ index: 0, left: 45_000 });
    x.at(106_000); expect(x.view().index).toBe(1);
  });

  test('during a rest: the work just finished; a "+30" on that rest is dropped', () => {
    const x = clock([W('A'), R(), W('B')]);
    x.m.start(); x.at(47_000);
    x.m.addRest();
    expect(x.view().left).toBe(43_000);
    x.m.back();
    expect(x.view()).toMatchObject({ index: 0, left: 45_000, length: 45_000 });
    x.at(47_000 + 45_000);
    expect(x.view()).toMatchObject({ index: 1, left: 15_000, length: 15_000 }); // the rest, at its own length
  });

  test('a second tap within 3 s goes further back; after 3 s it restarts again', () => {
    const x = clock([W('A'), R(), W('B'), R(), W('C')]);
    x.m.start(); x.at(130_000); // 10 s into C
    x.m.back(); expect(x.view().index).toBe(4); // restart C
    x.at(132_000); x.m.back(); expect(x.view().index).toBe(2); // 2 s later: B
    x.at(134_500); x.m.back(); expect(x.view().index).toBe(0); // and A
    x.at(140_000); x.m.back(); expect(x.view()).toMatchObject({ index: 0, left: 45_000 }); // 5.5 s on: restart A
  });

  test('paused: moves, stays paused, keeps the full length; Resume sets a new deadline', () => {
    const x = clock([W('A'), R(), W('B')]);
    x.m.start(); x.at(70_000); x.m.pause(); // 10 s into B
    x.m.back();
    expect(x.view()).toMatchObject({ phase: 'paused', index: 2, left: 45_000 });
    x.at(200_000); expect(x.view().left).toBe(45_000);
    x.m.back(); // still within B's first 3 s on the timer's clock: previous
    expect(x.view()).toMatchObject({ phase: 'paused', index: 0, left: 45_000 });
    x.set(300_000); x.m.start(); x.at(344_999); expect(x.view().index).toBe(0); x.at(345_000); expect(x.view().index).toBe(1);
  });

  test('after the end: the last work interval, running again, then done again', () => {
    const x = clock([W('A'), R(), W('B', 30)]);
    x.m.start(); expect(x.at(100_000)).toBe('done');
    x.m.back();
    expect(x.view()).toMatchObject({ phase: 'running', index: 2, left: 30_000 });
    expect(x.at(129_999)).not.toBe('done');
    expect(x.at(130_000)).toBe('done');
  });

  test('before Start: nothing moves', () => {
    const x = clock([W('A'), R(), W('B')]);
    x.m.back();
    expect(x.view()).toMatchObject({ phase: 'ready', index: 0, left: 45_000 });
    expect(x.m.peekBack()).toBeNull();
  });

  test('a tick that was due lands first: Back is measured in the interval the clock is really in', () => {
    const x = clock([W('A'), W('B')]);
    x.m.start(); x.at(44_950); // the last tick saw A with 50 ms left; B started at 45 s
    x.set(49_000); x.m.back(); // 4 s into B: restart B (not A, which the stale tick would say)
    expect(x.view()).toMatchObject({ index: 1, left: 45_000 });
  });

  test('peekBack says what Back would do, without moving', () => {
    const x = clock([W('A'), R(), W('B')]);
    x.m.start(); x.at(1_000);
    expect(x.m.peekBack()).toEqual({ index: 0, restart: true }); // nothing earlier
    x.at(61_000);
    expect(x.m.peekBack()).toEqual({ index: 0, restart: false });
    x.at(64_000);
    expect(x.m.peekBack()).toEqual({ index: 2, restart: true });
    expect(x.view().index).toBe(2);
  });

  test('the countdown plays again in full for the new run, once per second', () => {
    const x = clock([W('A', 12), R(5), W('B')], 3);
    x.m.start(); x.walk(10_500); // "3" and "2" of A's count have fired
    expect(x.of('count')).toEqual([9_000, 10_000]);
    x.m.back(); // restart A at 10.5 s → ends at 22.5 s
    x.walk(22_400);
    expect(x.of('count')).toEqual([9_000, 10_000, 19_500, 20_500, 21_500]);
  });

  test('"halfway": the left run\'s midpoint never plays late; the new run gets its own, once', () => {
    const x = clock([W('A'), R(), W('B')], 3, halfwayRule);
    x.m.start(); x.walk(22_000); // half a second before A's midpoint
    x.m.back(); // restart A at 22 s: its midpoint is now 44.5 s
    x.walk(44_400);
    expect(x.of('halfway')).toEqual([]);
    x.walk(46_000);
    expect(x.of('halfway')).toEqual([44_500]);
  });

  test('"halfway" already played: a restart plays it again for the new run', () => {
    const x = clock([W('A'), R(), W('B')], 3, halfwayRule);
    x.m.start(); x.walk(30_000);
    expect(x.of('halfway')).toEqual([22_500]);
    x.m.back();
    x.walk(60_000);
    expect(x.of('halfway')).toEqual([22_500, 52_500]);
  });

  test('reference behaviors still hold after Back: late ticks catch up, skip, +30 only in rests, pause keeps time', () => {
    const x = clock([W('A', 5), R(2), W('B', 5), R(2), W('C', 5)]);
    x.m.start(); x.at(8_000); // 1 s into B
    x.m.back(); expect(x.view().index).toBe(0);
    x.m.addRest(); expect(x.view().left).toBe(5_000); // work: +30 ignored
    expect(x.at(8_000 + 5_000 + 2_000 + 1_500)).toBe('intervalEnd'); // one late tick crosses A and its rest
    expect(x.view()).toMatchObject({ index: 2, left: 3_500 });
    x.m.skip(); expect(x.view()).toMatchObject({ index: 3, left: 2_000 });
    x.m.pause(); x.at(30_000); expect(x.view().left).toBe(2_000);
    x.m.start(); expect(x.at(30_000 + 2_000 + 5_000)).toBe('done');
  });
});
