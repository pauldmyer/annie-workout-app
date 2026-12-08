import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// Screenshots of the main screens, light and dark, on an iPhone 13, an iPhone SE and a 1440×900
// laptop, for design reviews (before/after contact sheets). Not a test: nothing here is asserted.
//   SCREENS_OUT=private/screens/after npx playwright test -c scripts/screens
// Fictional demo people only (the memory store), like the e2e tests. Its own port.
const PORT = 5191;

export default defineConfig({
  testDir: '.',
  testMatch: /screens\.spec\.ts/,
  timeout: 90_000,
  workers: 1,
  reporter: 'line',
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
    { name: 'iphone-se', use: { ...devices['iPhone SE'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ANNIE_DEV_PERSIST: '0' },
  },
});
