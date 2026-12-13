import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

// Luke, Dec 13 2026: the browser's gray pop-ups ("Leave this workout?" with Cancel / OK) don't match the
// app. Every question uses the app's own pop-up (src/ui/Sheet.tsx → Confirm), so none of these may come back.
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});
const NATIVE = /(?<![\w.$])(?:window\.|globalThis\.)?(confirm|alert)\s*\(|\b(?:window|globalThis)\.prompt\s*\(/;

describe('no browser pop-ups', () => {
  test.each(files(new URL('.', import.meta.url).pathname))('%s', (f) => {
    const hits = readFileSync(f, 'utf8').split('\n').map((l, i) => [i + 1, l] as const).filter(([, l]) => NATIVE.test(l) && !/^\s*(\/\/|\*)/.test(l));
    expect(hits.map(([n, l]) => `${n}: ${l.trim()}`)).toEqual([]);
  });
});
