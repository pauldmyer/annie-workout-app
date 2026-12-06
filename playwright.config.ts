import { defineConfig, devices } from '@playwright/test';

// End-to-end flows from docs/acceptance-tests.md, on an iPhone (WebKit) and a desktop browser.
// A dedicated port keeps these runs away from a `npm run dev` you may have open.
const PORT = 5179;
// The installable app and offline (e2e/pwa.spec.ts) need the production build: its service worker
// only exists there. Built into dist-e2e/ and served by `vite preview`, with the same memory API.
const PWA_PORT = 5180;
export const PWA_OUT_DIR = 'dist-e2e';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // One worker: every test starts from a fresh seed, and the dev server holds one shared store.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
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
      env: { ANNIE_DEV_PERSIST: '0' },
    },
    {
      command: `npx vite build --outDir ${PWA_OUT_DIR} --emptyOutDir --logLevel warn && npx vite preview --outDir ${PWA_OUT_DIR} --port ${PWA_PORT} --strictPort`,
      url: `http://localhost:${PWA_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { ANNIE_DEV_PERSIST: '0' },
    },
  ],
});
