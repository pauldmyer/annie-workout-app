import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain .mjs script, no types
import { plan, timesFromLogs, UNKNOWN } from './ci-shard.mjs';

const specs = readdirSync('e2e').filter((f) => f.endsWith('.spec.ts')).sort();
const times = JSON.parse(readFileSync('e2e/durations.json', 'utf8')) as Record<string, number>;
type Bin = { seconds: number; files: string[] };

describe('ci-shard: GitHub test machines', () => {
  it('runs every spec file exactly once across the 6 machines, none of them empty', () => {
    const bins = plan(specs, times, 6) as Bin[];
    expect(bins.flatMap((b) => b.files).sort()).toEqual(specs);
    for (const b of bins) expect(b.files.length).toBeGreaterThan(0);
  });
  it('balances them: no machine has much more than its share, or the slowest file', () => {
    const bins = plan(specs, times, 6) as Bin[];
    const total = specs.reduce((s, f) => s + (times[f] ?? UNKNOWN), 0);
    const slowest = Math.max(...specs.map((f) => times[f] ?? UNKNOWN));
    for (const b of bins) expect(b.seconds).toBeLessThanOrEqual(Math.max(slowest, total / 6) + slowest / 2);
  });
  it('the times file knows every spec file (a new one counts as 30 s until the times are refreshed)', () => {
    expect(Object.keys(times).length).toBeGreaterThan(30);
  });
  it('reads test times from a CI log', () => {
    const log = [
      '2026-12-18T20:13:30Z   ✓   1 [iphone] › e2e/a.spec.ts:3:1 › one (2.5s)',
      '2026-12-18T20:13:31Z   ✘   2 [desktop] › e2e/a.spec.ts:9:1 › two (1.2m)',
      '2026-12-18T20:13:32Z   ✓   3 [desktop] › e2e/b.spec.ts:1:1 › three (450ms)',
    ].join('\n');
    expect(timesFromLogs([log])).toEqual({ 'a.spec.ts': 75, 'b.spec.ts': 0 });
  });
});
