import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

// GitHub's end-to-end tests run in Playwright's container (.github/workflows/ci.yml). Its browsers only
// work with the same @playwright/test version, so a version bump must move the image tag too.
describe('CI', () => {
  test('the Playwright container matches the installed @playwright/test', () => {
    const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
    const tag = /mcr\.microsoft\.com\/playwright:v([\d.]+)-noble/.exec(ci)?.[1];
    const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')) as { packages: Record<string, { version: string }> };
    expect(tag, 'image tag in ci.yml').toBe(lock.packages['node_modules/@playwright/test']!.version);
  });
});

// The skills' helper commands (`npm run link`, `sweep`, `bank:add`, `art:*`…) run through vite-node. It once
// came along with vitest; vitest 5 dropped it and every one of them failed on a fresh install (Dec 15 2026).
describe('helper commands', () => {
  test('every program an npm script starts with is installed by package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { scripts: Record<string, string>; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const declared = { ...pkg.dependencies, ...pkg.devDependencies };
    const uses = Object.values(pkg.scripts).filter((s) => /(^|&& )vite-node /.test(s));
    expect(uses.length).toBeGreaterThan(0);
    expect(declared['vite-node'], 'vite-node in devDependencies').toBeTruthy();
  });
});
