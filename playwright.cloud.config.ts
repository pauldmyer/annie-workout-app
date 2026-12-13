import { existsSync } from 'node:fs';
import { devices, type PlaywrightTestConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * The e2e tests in a Claude cloud workspace (the family project's sessions, and Luke's), where
 * Playwright's own WebKit and headless shell can't be downloaded: the same tests on an Android-size
 * phone and a 1440 px laptop, in the workspace's Chrome. GitHub still runs the real iPhone (WebKit)
 * project on every pull request. Use one worker: two give false failures on a two-core workspace.
 *
 *   npm run e2e:cloud -- e2e/clients-edit.spec.ts e2e/parity.spec.ts
 *
 * Known to fail here and pass on GitHub (a phone-size Chrome, not WebKit): builder.spec.ts:92 and
 * schedule.spec.ts:40 and :102 on phone-chrome. Anything else that fails is real.
 */
const chrome = existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] } : {};
const config: PlaywrightTestConfig = {
  ...base,
  workers: 1,
  // Only the dev server: the offline tests (pwa.spec.ts) need the production build and WebKit, so GitHub runs them.
  webServer: Array.isArray(base.webServer) ? [base.webServer[0]!] : base.webServer,
  projects: [
    { name: 'phone-chrome', testIgnore: /pwa\.spec\.ts/, use: { ...devices['Pixel 7'], launchOptions: chrome } },
    { name: 'desktop-chrome', testIgnore: /pwa\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: chrome } },
  ],
};
export default config;
