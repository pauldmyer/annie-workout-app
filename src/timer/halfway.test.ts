import { describe, expect, test } from 'vitest';
import { BANK } from '../../shared/bank';
import { compile } from '../../shared/compile';
import { blankFrom } from '../../shared/templates';
import type { Workout } from '../../shared/types';
import { HALFWAY } from './halfway';
import { withLeadIn } from './run-steps';

// Paul, Dec 8 2026: no "That's halfway" in the warm-up or the stretches; the closing plank gets it.
const byId = new Map(BANK.map((e) => [e.id, e]));
function filled(w: Workout): Workout {
  let n = 0;
  for (const s of w.sections) s.moves = Array.from({ length: s.slots ?? 0 }, () => ({ id: `m${n}`, exerciseId: BANK[n++ % BANK.length]!.id }));
  return w;
}

describe('"That\'s halfway"', () => {
  test.each(['4x2', '3x3', 'friday'] as const)('%s: every set move gets it; of the warm-up, blocks and stretches, only the plank', (id) => {
    const steps = withLeadIn(compile(filled(blankFrom(id, { warmupOnFriday: true })), byId));
    const yes = steps.filter((s) => HALFWAY!.eligible(s));
    const blocks = yes.filter((s) => s.block);
    expect(blocks.map((s) => s.name)).toEqual(id === 'friday' ? [] : ['Plank']);
    expect(steps.some((s) => s.block === 'Warm-up')).toBe(true);
    for (const s of steps.filter((s) => s.kind === 'work' && !s.block)) expect(HALFWAY!.eligible(s), s.name).toBe(true);
    expect(steps.filter((s) => s.lead).every((s) => !HALFWAY!.eligible(s))).toBe(true);
  });
});
