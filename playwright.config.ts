import { defineConfig, devices } from '@playwright/test';

// End-to-end flows from docs/acceptance-tests.md, on an iPhone (WebKit) and a desktop browser.
// A dedicated port keeps these runs away from a `npm run dev` you may have open.
const PORT = 5179;
// The installable app and offline (e2e/pwa.spec.ts) need the production build: its service worker
// only exists there. Built into dist-e2e/ and served by `vite preview`, with the same memory API.
const PWA_PORT = 5180;
export const PWA_OUT_DIR = 'dist-e2e';
// Annie's time zone, for the browser and the test servers alike (Dec 10 2026). On GitHub's machines
// (UTC) the day used to change at 5 pm Denver, mid-afternoon, and a test that published for "today"
// and then looked at a client's Today could straddle it. Now the day changes at midnight in Denver.
const TZ = 'America/Denver';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // One worker: every test starts from a fresh seed, and the dev server holds one shared store.
  workers: 1,
  // Test by test, not file by file, when GitHub splits the run across machines (`--shard`): a slow file no
  // longer lands whole on one machine (Dec 18 2026: one took 20 min while the others took 5). With one
  // worker the tests still run one at a time, and no file shares state between its tests.
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    timezoneId: TZ,
  },
  projects: [
    { name: 'iphone', testIgnore: /pwa\.spec\.ts/, use: { ...devices['iPhone 13'] } },
    { name: 'desktop', testIgnore: /pwa\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'iphone-app', testMatch: /pwa\.spec\.ts/, use: { ...devices['iPhone 13'], baseURL: `http://localhost:${PWA_PORT}` } },
    { name: 'desktop-app', testMatch: /pwa\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: `http://localhost:${PWA_PORT}` } },
  ],
  webServer: [
    {
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      // Every test starts from fresh demo data: never load or save private/dev-store-*.json.
      env: { ANNIE_DEV_PERSIST: '0', TZ },
    },
    {
      command: `npx vite build --outDir ${PWA_OUT_DIR} --emptyOutDir --logLevel warn && npx vite preview --outDir ${PWA_OUT_DIR} --port ${PWA_PORT} --strictPort`,
      url: `http://localhost:${PWA_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { ANNIE_DEV_PERSIST: '0', TZ },
    },
  ],
});
